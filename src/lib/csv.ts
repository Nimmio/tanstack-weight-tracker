/**
 * Prevents a free-text cell from being interpreted as a spreadsheet formula.
 *
 * @param cell - The raw cell value.
 * @returns The cell with a leading apostrophe when it starts dangerously.
 */
function sanitizeCell(cell: string): string {
	return /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
}

/**
 * Quotes one CSV cell, doubling embedded quotes.
 *
 * @param cell - The raw cell value.
 * @returns The quoted cell.
 */
function quoteCell(cell: string): string {
	return `"${cell.replaceAll('"', '""')}"`;
}

/**
 * Builds a CSV document. Only the free-text "note" column is sanitized against
 * formula injection; date and numeric columns are exported unchanged.
 *
 * @param rows - Rows of cells, including the header row.
 * @returns The CSV text.
 */
export function buildCsv(rows: string[][]): string {
	const noteIndex =
		rows[0]?.findIndex((cell) => cell.toLowerCase() === "note") ?? -1;

	return rows
		.map((row, rowIndex) =>
			row
				.map((cell, columnIndex) =>
					quoteCell(
						rowIndex > 0 && columnIndex === noteIndex
							? sanitizeCell(cell)
							: cell,
					),
				)
				.join(","),
		)
		.join("\n");
}

/**
 * Builds a CSV document from rows and triggers a browser download.
 *
 * @param filename - Suggested download name.
 * @param rows - Rows of cells, including the header row.
 */
export function downloadCsv(filename: string, rows: string[][]): void {
	const csv = buildCsv(rows);
	const url = URL.createObjectURL(
		new Blob([csv], { type: "text/csv;charset=utf-8" }),
	);
	const link = document.createElement("a");
	link.href = url;
	link.download = filename;
	link.click();
	URL.revokeObjectURL(url);
}
