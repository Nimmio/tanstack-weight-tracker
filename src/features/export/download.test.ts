import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadExportZip } from "./download";

describe("downloadExportZip", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
		vi.useRealTimers();
	});

	it("fetches the archive and triggers a download", async () => {
		vi.useFakeTimers();
		const fetchMock = vi.fn().mockResolvedValue({
			ok: true,
			status: 200,
			blob: async () => new Blob(["zip"]),
		});
		vi.stubGlobal("fetch", fetchMock);
		const createSpy = vi
			.spyOn(URL, "createObjectURL")
			.mockReturnValue("blob:export");
		const revokeSpy = vi.spyOn(URL, "revokeObjectURL");
		const clickSpy = vi
			.spyOn(HTMLAnchorElement.prototype, "click")
			.mockImplementation(() => {});

		await downloadExportZip();

		expect(fetchMock).toHaveBeenCalledWith("/api/export");
		expect(createSpy).toHaveBeenCalled();
		expect(clickSpy).toHaveBeenCalled();
		expect(revokeSpy).not.toHaveBeenCalled();
		vi.runAllTimers();
		expect(revokeSpy).toHaveBeenCalledWith("blob:export");
	});

	it("throws on a failed response", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue({ ok: false, status: 500 }),
		);

		await expect(downloadExportZip()).rejects.toThrow(/500/);
	});
});
