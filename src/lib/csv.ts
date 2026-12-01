/**
 * Builds a CSV document from rows and triggers a browser download.
 *
 * @param filename - Suggested download name.
 * @param rows - Rows of cells, including the header row.
 */
export function downloadCsv(filename: string, rows: string[][]): void {
	const csv = rows
		.map((row) =>
			row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(","),
		)
		.join("\n");
	const url = URL.createObjectURL(
		new Blob([csv], { type: "text/csv;charset=utf-8" }),
	);
	const link = document.createElement("a");
	link.href = url;
	link.download = filename;
	link.click();
	URL.revokeObjectURL(url);
}
