const FORBIDDEN_PROD_VALUES = [
	// Kept because old installs may still carry these credentials.
	"minioadmin",
	// Default credentials from the development Garage container.
	"GKa81523fa261a7a96ebd036ea",
	"a413b640ece84bfadcebc69aae9e81a2ef21de68d5b20e87a70241f782528782",
	"postgres",
	"changeme",
	"secret",
];

const FORBIDDEN_AUTH_SECRETS = [
	"changeme",
	"change-me",
	"your-secret",
	"secret",
	"dev-secret",
	"ci-test-secret",
	"a".repeat(32),
];

/**
 * Counts the distinct characters in a value. A short alphabet is a cheap proxy
 * for a low-entropy secret such as `aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa`.
 *
 * @param value - The candidate secret.
 * @returns Number of distinct characters.
 */
export function distinctCharacters(value: string): number {
	return new Set(value).size;
}

/**
 * Throws when a production secret is a known placeholder or has too small an
 * alphabet to be safe.
 *
 * @param value - The secret to inspect.
 * @param name - Variable name used in the error message.
 */
function assertStrongSecret(value: string, name: string): void {
	const lower = value.toLowerCase();
	if (
		FORBIDDEN_AUTH_SECRETS.some((forbidden) => lower.includes(forbidden)) ||
		distinctCharacters(value) < 10
	) {
		throw new Error(
			`Refusing to start: ${name} looks weak (use a high-entropy value, e.g. openssl rand -base64 32)`,
		);
	}
}

/**
 * Returns true when a hostname is a loopback, private LAN, or CGNAT address.
 *
 * @param hostname - Hostname from a URL.
 * @returns True for addresses that are not routed on the public internet.
 */
export function isPrivateHostname(hostname: string): boolean {
	const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
	if (host === "localhost" || host === "::1" || host.endsWith(".local")) {
		return true;
	}
	if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) {
		return true;
	}
	const match = /^172\.(\d{1,3})\./.exec(host);
	if (match && Number(match[1]) >= 16 && Number(match[1]) <= 31) {
		return true;
	}
	const cgnat = /^100\.(\d{1,3})\./.exec(host);
	if (cgnat && Number(cgnat[1]) >= 64 && Number(cgnat[1]) <= 127) {
		return true;
	}
	return /^(fc|fd)[0-9a-f]{2}:/i.test(host);
}

/**
 * Warns when plain HTTP is explicitly allowed for a non-private host.
 *
 * @param values - Parsed environment values.
 */
export function warnInsecureHttp(values: {
	ALLOW_INSECURE_HTTP?: boolean;
	BETTER_AUTH_URL: string;
	S3_ENDPOINT: string;
}): void {
	if (!values.ALLOW_INSECURE_HTTP) return;
	for (const rawUrl of [values.BETTER_AUTH_URL, values.S3_ENDPOINT]) {
		try {
			const url = new URL(rawUrl);
			if (url.protocol !== "http:") continue;
			if (!isPrivateHostname(url.hostname)) {
				console.warn(
					`[security] ALLOW_INSECURE_HTTP=true but ${url.origin} is not a private or loopback address. Session cookies and presigned photo URLs travel in clear text.`,
				);
			}
		} catch {
			// URL validation happens during environment parsing.
		}
	}
}

/**
 * Throws when production is configured with default or insecure values.
 *
 * @param values - Parsed environment values.
 * @param nodeEnv - The current NODE_ENV.
 * @throws Error describing the first insecure setting.
 */
export function assertProductionEnv(
	values: {
		S3_ACCESS_KEY: string;
		S3_SECRET_KEY: string;
		DATABASE_URL: string;
		BETTER_AUTH_URL: string;
		BETTER_AUTH_SECRET: string;
		S3_ENDPOINT: string;
		S3_INTERNAL_ENDPOINT?: string;
		ALLOW_INSECURE_HTTP?: boolean;
	},
	nodeEnv: string | undefined,
): void {
	if (nodeEnv !== "production") return;
	if (
		FORBIDDEN_PROD_VALUES.includes(values.S3_ACCESS_KEY) ||
		FORBIDDEN_PROD_VALUES.includes(values.S3_SECRET_KEY)
	) {
		throw new Error("Refusing to start: default S3 credentials in production");
	}
	if (values.S3_SECRET_KEY.length < 24) {
		throw new Error(
			"Refusing to start: S3_SECRET_KEY must be at least 24 characters in production",
		);
	}
	assertStrongSecret(values.BETTER_AUTH_SECRET, "BETTER_AUTH_SECRET");
	if (
		/\/\/postgres:postgres@/.test(values.DATABASE_URL) ||
		/:\/\/[^/@:]+:@/.test(values.DATABASE_URL)
	) {
		throw new Error(
			"Refusing to start: default or empty database credentials in production",
		);
	}
	// Only browser-facing URLs must be https. S3_INTERNAL_ENDPOINT is reached
	// over the private cluster network and is commonly plain http.
	if (
		!values.ALLOW_INSECURE_HTTP &&
		(!values.BETTER_AUTH_URL.startsWith("https://") ||
			!values.S3_ENDPOINT.startsWith("https://"))
	) {
		throw new Error(
			"Refusing to start: BETTER_AUTH_URL and S3_ENDPOINT must use https in production (set ALLOW_INSECURE_HTTP=true for a private LAN install)",
		);
	}
	warnInsecureHttp(values);
}
