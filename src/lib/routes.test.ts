import { describe, expect, it } from "vitest";
import { isPublicPath } from "./routes";

describe("isPublicPath", () => {
	it.each([
		"/login",
		"/signup",
		"/forgot-password",
		"/reset-password",
	])("returns true for %s", (path) => {
		expect(isPublicPath(path)).toBe(true);
	});

	it.each([
		"/",
		"/history",
		"/photos",
		"/settings",
	])("returns false for %s", (path) => {
		expect(isPublicPath(path)).toBe(false);
	});
});
