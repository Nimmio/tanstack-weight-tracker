import { describe, expect, it, vi } from "vitest";
import { logStreamErrors } from "./stream";

describe("logStreamErrors", () => {
	it("passes chunks through unchanged", async () => {
		const source = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(new Uint8Array([1, 2]));
				controller.close();
			},
		});

		const response = new Response(logStreamErrors(source, "test"));
		const bytes = new Uint8Array(await response.arrayBuffer());

		expect([...bytes]).toEqual([1, 2]);
	});

	it("logs a source failure and errors the wrapped stream", async () => {
		const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
		const source = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.error(new Error("bucket down"));
			},
		});

		const reader = logStreamErrors(source, "export zip").getReader();

		await expect(reader.read()).rejects.toThrow("bucket down");
		expect(errorLog).toHaveBeenCalledOnce();
		expect(String(errorLog.mock.calls[0]?.[0])).toContain("export zip");
		errorLog.mockRestore();
	});
});
