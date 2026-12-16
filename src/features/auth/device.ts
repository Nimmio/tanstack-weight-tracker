/**
 * Builds a short human-readable device label from a user-agent string.
 *
 * @param userAgent - Browser user-agent header, or null.
 * @returns A label such as "Chrome · Linux", or null when unknown.
 */
export function describeDevice(
	userAgent: string | null | undefined,
): string | null {
	if (!userAgent?.trim()) return null;
	const ua = userAgent;
	const browser = /Edg\//.test(ua)
		? "Edge"
		: /Chrome\//.test(ua)
			? "Chrome"
			: /Firefox\//.test(ua)
				? "Firefox"
				: /Safari\//.test(ua)
					? "Safari"
					: null;
	const os = /Android/.test(ua)
		? "Android"
		: /iPhone|iPad|iPod/.test(ua)
			? "iOS"
			: /Windows/.test(ua)
				? "Windows"
				: /Mac OS X|Macintosh/.test(ua)
					? "macOS"
					: /Linux/.test(ua)
						? "Linux"
						: null;

	if (browser && os) return `${browser} · ${os}`;
	return browser ?? os ?? ua.slice(0, 80);
}
