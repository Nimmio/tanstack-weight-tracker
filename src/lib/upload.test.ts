import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	UPLOAD_RESPONSE_MS,
	UPLOAD_STALL_MS,
	UploadError,
	uploadFileToS3,
} from "./upload";

type Listener = () => void;

class FakeXMLHttpRequest {
	static instances: FakeXMLHttpRequest[] = [];
	method = "";
	url = "";
	headers: Record<string, string> = {};
	upload = {
		listeners: new Map<string, Array<(event: ProgressEvent) => void>>(),
		addEventListener(type: string, listener: (event: ProgressEvent) => void) {
			const list = this.listeners.get(type) ?? [];
			list.push(listener);
			this.listeners.set(type, list);
		},
	};
	status = 0;
	abort = vi.fn();
	listeners = new Map<string, Listener[]>();

	constructor() {
		FakeXMLHttpRequest.instances.push(this);
	}

	open(method: string, url: string) {
		this.method = method;
		this.url = url;
	}

	setRequestHeader(key: string, value: string) {
		this.headers[key] = value;
	}

	addEventListener(type: string, listener: Listener) {
		const list = this.listeners.get(type) ?? [];
		list.push(listener);
		this.listeners.set(type, list);
	}

	send(body: unknown) {
		this.sentBody = body;
	}

	emit(type: string) {
		for (const listener of this.listeners.get(type) ?? []) listener();
	}

	emitProgress(loaded: number, total: number) {
		for (const listener of this.upload.listeners.get("progress") ?? []) {
			listener({ lengthComputable: true, loaded, total } as ProgressEvent);
		}
	}

	/** Signals that the browser handed over the last byte. */
	emitSent() {
		for (const listener of this.upload.listeners.get("load") ?? []) {
			listener({} as ProgressEvent);
		}
	}

	sentBody: unknown;
}

const originalXHR = globalThis.XMLHttpRequest;

describe("uploadFileToS3", () => {
	afterEach(() => {
		globalThis.XMLHttpRequest = originalXHR;
		FakeXMLHttpRequest.instances = [];
	});

	function installFakeXhr() {
		globalThis.XMLHttpRequest =
			FakeXMLHttpRequest as unknown as typeof XMLHttpRequest;
	}

	function latestRequest(): FakeXMLHttpRequest {
		const request = FakeXMLHttpRequest.instances.at(-1);
		if (!request) throw new Error("No XHR request was created");
		return request;
	}

	it("PUTs the file with its content type and reports progress", async () => {
		installFakeXhr();
		const file = new File(["data"], "photo.jpg", { type: "image/jpeg" });
		const progress: number[] = [];

		const promise = uploadFileToS3("https://signed.example/put", file, {
			onProgress: (percent) => progress.push(percent),
		});
		const request = FakeXMLHttpRequest.instances[0];
		expect(request?.method).toBe("PUT");
		expect(request?.url).toBe("https://signed.example/put");
		expect(request?.headers["Content-Type"]).toBe("image/jpeg");
		expect(request?.sentBody).toBe(file);

		request?.emitProgress(50, 100);
		if (request) request.status = 200;
		request?.emit("load");
		await expect(promise).resolves.toBeUndefined();
		expect(progress).toEqual([50, 100]);
	});

	it("rejects on a non-2xx response", async () => {
		installFakeXhr();
		const file = new File(["data"], "photo.jpg", { type: "image/jpeg" });

		const promise = uploadFileToS3("https://signed.example/put", file);
		const request = latestRequest();
		request.status = 500;
		request.emit("load");

		await expect(promise).rejects.toThrow("Upload failed (500)");
		await expect(promise).rejects.toMatchObject({
			name: "UploadError",
			reason: "rejected",
		});
	});

	it("rejects on a network error", async () => {
		installFakeXhr();
		const file = new File(["data"], "photo.jpg", { type: "image/jpeg" });

		const promise = uploadFileToS3("https://signed.example/put", file);
		FakeXMLHttpRequest.instances[0]?.emit("error");

		await expect(promise).rejects.toBeInstanceOf(UploadError);
		await expect(promise).rejects.toMatchObject({ reason: "network" });
	});

	it("ignores non-computable progress events", async () => {
		installFakeXhr();
		const file = new File(["data"], "photo.jpg", { type: "image/jpeg" });
		const progress = vi.fn();

		const promise = uploadFileToS3("https://signed.example/put", file, {
			onProgress: progress,
		});
		const request = latestRequest();
		for (const listener of request.upload.listeners.get("progress") ?? []) {
			listener({
				lengthComputable: false,
				loaded: 10,
				total: 0,
			} as ProgressEvent);
		}
		request.status = 204;
		request.emit("load");

		await expect(promise).resolves.toBeUndefined();
		expect(progress).toHaveBeenCalledWith(100);
		expect(progress).not.toHaveBeenCalledWith(0);
	});

	describe("time limits and cancelling", () => {
		const url = "https://signed.example/put";
		const file = new File(["data"], "photo.jpg", { type: "image/jpeg" });

		beforeEach(() => {
			vi.useFakeTimers();
			installFakeXhr();
		});

		afterEach(() => {
			vi.useRealTimers();
		});

		/** Starts an upload and records how it ends. */
		function start(signal?: AbortSignal) {
			const outcome = { error: undefined as unknown, done: false };
			uploadFileToS3(url, file, { signal }).then(
				() => {
					outcome.done = true;
				},
				(error: unknown) => {
					outcome.error = error;
				},
			);
			return { outcome, request: latestRequest() };
		}

		it("stops after 30 seconds without progress, not earlier", async () => {
			const { outcome, request } = start();

			await vi.advanceTimersByTimeAsync(UPLOAD_STALL_MS - 1000);
			expect(outcome.error).toBeUndefined();
			expect(request.abort).not.toHaveBeenCalled();

			await vi.advanceTimersByTimeAsync(1000);
			expect(request.abort).toHaveBeenCalledOnce();
			expect(outcome.error).toMatchObject({
				name: "UploadError",
				reason: "timeout",
			});
		});

		it("lets a slow upload run as long as it moves", async () => {
			const { outcome, request } = start();

			for (let step = 1; step <= 15; step += 1) {
				await vi.advanceTimersByTimeAsync(20_000);
				request.emitProgress(step, 100);
			}
			request.status = 200;
			request.emit("load");
			await vi.advanceTimersByTimeAsync(0);

			expect(outcome).toEqual({ done: true, error: undefined });
			expect(vi.getTimerCount()).toBe(0);
		});

		it("does not count a repeated byte position as progress", async () => {
			const { outcome, request } = start();

			request.emitProgress(50, 100);
			await vi.advanceTimersByTimeAsync(20_000);
			request.emitProgress(50, 100);
			await vi.advanceTimersByTimeAsync(10_000);

			expect(outcome.error).toMatchObject({ reason: "timeout" });
		});

		it("waits 60 seconds for the answer after the last byte", async () => {
			const { outcome, request } = start();

			await vi.advanceTimersByTimeAsync(20_000);
			request.emitProgress(100, 100);
			request.emitSent();
			await vi.advanceTimersByTimeAsync(UPLOAD_RESPONSE_MS - 1000);
			expect(outcome.error).toBeUndefined();

			await vi.advanceTimersByTimeAsync(1000);
			expect(request.abort).toHaveBeenCalledOnce();
			expect(outcome.error).toMatchObject({ reason: "timeout" });
		});

		it("does not start when it was cancelled before", async () => {
			const controller = new AbortController();
			controller.abort();

			await expect(
				uploadFileToS3(url, file, { signal: controller.signal }),
			).rejects.toMatchObject({ name: "AbortError" });
			expect(FakeXMLHttpRequest.instances).toHaveLength(0);
			expect(vi.getTimerCount()).toBe(0);
		});

		it("cancels a running upload", async () => {
			const controller = new AbortController();
			const { outcome, request } = start(controller.signal);

			controller.abort();
			await vi.advanceTimersByTimeAsync(0);

			expect(request.abort).toHaveBeenCalledOnce();
			expect(outcome.error).toBeInstanceOf(DOMException);
			expect(outcome.error).toMatchObject({ name: "AbortError" });
			expect(vi.getTimerCount()).toBe(0);
		});

		it.each(["load", "error"])(
			"leaves no timer or listener behind after %s",
			async (end) => {
				const controller = new AbortController();
				const remove = vi.spyOn(controller.signal, "removeEventListener");
				const { request } = start(controller.signal);

				request.status = 200;
				request.emit(end);
				await vi.advanceTimersByTimeAsync(0);
				// A late event must not start the timer again.
				request.emitProgress(99, 100);
				request.emitSent();
				controller.abort();

				expect(vi.getTimerCount()).toBe(0);
				expect(remove).toHaveBeenCalledWith("abort", expect.any(Function));
				expect(request.abort).not.toHaveBeenCalled();
			},
		);
	});
});
