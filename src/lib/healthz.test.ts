import { describe, expect, it, vi } from "vitest";
import { handleHealthz } from "./healthz";

function request(url: string): Request {
	return new Request(`http://localhost:3000${url}`);
}

describe("handleHealthz", () => {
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
		error.mockRestore();
	});
});
