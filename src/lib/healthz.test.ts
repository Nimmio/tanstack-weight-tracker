import { afterEach, describe, expect, it, vi } from "vitest";
import { handleHealthz } from "./healthz";

function request(url: string): Request {
	return new Request(`http://localhost:3000${url}`);
}

describe("handleHealthz", () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.useRealTimers();
	});

	it("answers liveness checks without probing the database", async () => {
		const probe = vi.fn(async () => undefined);

		const response = await handleHealthz(request("/api/healthz"), probe);

		expect(response.status).toBe(200);
		expect(await response.text()).toBe("ok");
		expect(probe).not.toHaveBeenCalled();
	});

	it("runs the probe for deep checks", async () => {
		const probe = vi.fn(async () => [{ "?column?": 1 }]);

		const response = await handleHealthz(request("/api/healthz?deep=1"), probe);

		expect(response.status).toBe(200);
		expect(await response.text()).toBe("ok");
		expect(probe).toHaveBeenCalledTimes(1);
	});

	it("returns 503 when the deep probe fails", async () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		const probe = vi.fn(async () => {
			throw new Error("database unreachable");
		});

		const response = await handleHealthz(request("/api/healthz?deep=1"), probe);

		expect(response.status).toBe(503);
		expect(await response.text()).toBe("unavailable");
		expect(error).toHaveBeenCalledTimes(1);
	});

	it("caches deep results for five seconds", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
		const probe = vi.fn(async () => undefined);

		const first = await handleHealthz(request("/api/healthz?deep=1"), probe);
		vi.advanceTimersByTime(4000);
		const second = await handleHealthz(request("/api/healthz?deep=1"), probe);

		expect(first.status).toBe(200);
		expect(second.status).toBe(200);
		expect(probe).toHaveBeenCalledTimes(1);

		vi.advanceTimersByTime(1000);
		await handleHealthz(request("/api/healthz?deep=1"), probe);
		expect(probe).toHaveBeenCalledTimes(2);
	});

	it("caches failed deep results too and keeps liveness unlimited", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		const probe = vi.fn(async () => {
			throw new Error("database unreachable");
		});

		const first = await handleHealthz(request("/api/healthz?deep=1"), probe);
		const second = await handleHealthz(request("/api/healthz?deep=1"), probe);
		const live = await handleHealthz(request("/api/healthz"), probe);

		expect(first.status).toBe(503);
		expect(second.status).toBe(503);
		expect(live.status).toBe(200);
		expect(await live.text()).toBe("ok");
		expect(probe).toHaveBeenCalledTimes(1);
		expect(error).toHaveBeenCalledTimes(1);
	});

	it("runs only one probe for concurrent deep checks", async () => {
		let release: () => void = () => {};
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		const probe = vi.fn(async () => {
			await gate;
		});

		const pending = Promise.all([
			handleHealthz(request("/api/healthz?deep=1"), probe),
			handleHealthz(request("/api/healthz?deep=1"), probe),
		]);
		await Promise.resolve();
		release();
		const responses = await pending;

		expect(responses.map((response) => response.status)).toEqual([200, 200]);
		expect(probe).toHaveBeenCalledTimes(1);
	});
});
