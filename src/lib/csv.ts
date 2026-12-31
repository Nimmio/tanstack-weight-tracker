const FORMULA_START = /^[=+\-@\t\r]/;

/**
 * Prevents a free-text cell from being interpreted as a spreadsheet formula.
 *
 * @param cell - The raw cell value.
 * @returns The cell with a leading apostrophe when it starts dangerously.
 */
function sanitizeCell(cell: string): string {
	return FORMULA_START.test(cell) ? `'${cell}` : cell;
}

/**
 * Removes the export formula guard from a parsed cell. Plain apostrophes are
 * left alone; only the guard added by {@link sanitizeCell} is removed.
 *
 * @param cell - The parsed cell.
 * @returns The cell without a formula-guard prefix.
 */
function stripFormulaGuard(cell: string): string {
	return cell.startsWith("'") && FORMULA_START.test(cell.slice(1))
		? cell.slice(1)
		: cell;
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
 * Picks the delimiter from the first record, ignoring quoted text.
 *
 * @param input - CSV text without a BOM.
 * @returns Semicolon when it is more frequent than comma, otherwise comma.
 */
function detectDelimiter(input: string): "," | ";" {
	let commas = 0;
	let semicolons = 0;
	let inQuotes = false;

	for (let index = 0; index < input.length; index += 1) {
		const char = input[index];
		if (char === '"') {
			if (inQuotes && input[index + 1] === '"') {
				index += 1;
			} else {
				inQuotes = !inQuotes;
			}
			continue;
		}
		if (inQuotes) continue;
		if (char === "\n" || char === "\r") break;
		if (char === ",") commas += 1;
		if (char === ";") semicolons += 1;
	}

	return semicolons > commas ? ";" : ",";
}

/**
 * Parses CSV text with quoted fields, escaped quotes, embedded newlines, a BOM,
 * CRLF line endings, comma or semicolon delimiters, and the formula guard added
 * by the export. Pure; does not validate the resulting rows.
 *
 * @param text - The raw CSV text.
 * @returns Rows of cell values, with a trailing newline not creating an extra row.
 */
export function parseCsv(text: string): string[][] {
	const input = text.startsWith("\uFEFF") ? text.slice(1) : text;
	if (input.length === 0) return [];

	const delimiter = detectDelimiter(input);
	const rows: string[][] = [];
	let row: string[] = [];
	let field = "";
	let inQuotes = false;

	const pushField = () => {
		row.push(stripFormulaGuard(field));
		field = "";
	};

	for (let index = 0; index < input.length; index += 1) {
		const char = input[index];

		if (inQuotes) {
			if (char === '"') {
				if (input[index + 1] === '"') {
					field += '"';
					index += 1;
				} else {
					inQuotes = false;
				}
			} else {
				field += char;
			}
			continue;
		}

		if (char === '"' && field.length === 0) {
			inQuotes = true;
		} else if (char === delimiter) {
			pushField();
		} else if (char === "\r" || char === "\n") {
			if (char === "\r" && input[index + 1] === "\n") {
				index += 1;
			}
			pushField();
			rows.push(row);
			row = [];
		} else {
			field += char;
		}
	}

	if (field.length > 0 || row.length > 0) {
		pushField();
		rows.push(row);
	}

	return rows;
}

/**
 * Builds a CSV document from rows and triggers a browser download. Prepends a
 * UTF-8 BOM so spreadsheet tools detect the encoding, and revokes the object URL
 * after a short delay so the browser can finish opening the blob.
 *
 * @param filename - Suggested download name.
 * @param rows - Rows of cells, including the header row.
 */
export function downloadCsv(filename: string, rows: string[][]): void {
	const csv = buildCsv(rows);
	const url = URL.createObjectURL(
		new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
	);
	const link = document.createElement("a");
	link.href = url;
	link.download = filename;
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
