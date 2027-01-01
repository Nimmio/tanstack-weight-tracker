import { afterEach, describe, expect, it, vi } from "vitest";
import { uploadFileToS3 } from "./upload";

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

		const promise = uploadFileToS3(
			"https://signed.example/put",
			file,
			(percent) => progress.push(percent),
		);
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
	});

	it("rejects on a network error", async () => {
		installFakeXhr();
		const file = new File(["data"], "photo.jpg", { type: "image/jpeg" });

		const promise = uploadFileToS3("https://signed.example/put", file);
		FakeXMLHttpRequest.instances[0]?.emit("error");

		await expect(promise).rejects.toThrow("Upload failed");
	});

	it("ignores non-computable progress events", async () => {
		installFakeXhr();
		const file = new File(["data"], "photo.jpg", { type: "image/jpeg" });
		const progress = vi.fn();

		const promise = uploadFileToS3(
			"https://signed.example/put",
			file,
			progress,
		);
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
});
