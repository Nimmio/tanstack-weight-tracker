import { describe, expect, it } from "vitest";
import { suggestGoalType } from "./direction";

describe("suggestGoalType", () => {
	it.each([
		["CUT", 95, 81.5, "BULK"],
		["CUT", 70, 80, null],
		["CUT", 80, 80, null],
		["BULK", 70, 80, "CUT"],
		["BULK", 90, 80, null],
		["BULK", 80, 80, null],
		["MAINTAIN", 95, 80, null],
		["MAINTAIN", 70, 80, null],
	] as const)(
		"%s with target %d from %d suggests %s",
		(type, target, reference, expected) => {
			expect(suggestGoalType(type, target, reference)).toBe(expected);
		},
	);
});
