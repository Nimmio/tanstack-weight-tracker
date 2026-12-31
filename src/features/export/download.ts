/**
 * Downloads the full export ZIP through fetch so HTTP errors can be shown to
 * the user instead of silently navigating to an error response.
 *
 * @param filename - Suggested download file name.
 * @throws Error when the server responds with a non-OK status.
 */
export async function downloadExportZip(
	filename = "weight-tracker-export.zip",
): Promise<void> {
	const response = await fetch("/api/export");
	if (!response.ok) {
		throw new Error(`Export failed with status ${response.status}`);
	}
	const blob = await response.blob();
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = filename;
	link.click();
	// Delay revocation so the browser can start reading the blob first.
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
