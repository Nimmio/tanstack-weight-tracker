const MAX_FULL_NAME_LENGTH = 20;

/**
 * Chooses a compact but robust name fragment for the dashboard greeting.
 * Short names (including titles like "Dr. Anna") stay whole; longer names fall
 * back to the first whitespace-separated token.
 *
 * @param name - Raw display name from the session.
 * @returns Trimmed greeting name, or null when no name is available.
 */
export function greetingName(name: string | null | undefined): string | null {
	const normalized = name?.trim().replace(/\s+/g, " ");
	if (!normalized) {
		return null;
	}
	if (normalized.length <= MAX_FULL_NAME_LENGTH) {
		return normalized;
	}
	return normalized.split(" ")[0] ?? null;
}
