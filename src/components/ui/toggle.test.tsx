import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { buttonVariants } from "./button";
import { Toggle, toggleVariants } from "./toggle";

const sources = import.meta.glob<string>(
	["../../**/*.tsx", "!../../**/*.test.tsx"],
	{ query: "?raw", import: "default", eager: true },
);

describe("touch targets", () => {
	it.each(["default", "sm"] as const)(
		"keeps %s buttons 40px on mobile",
		(size) => {
			expect(buttonVariants({ size }).split(" ")).toContain("max-sm:h-10");
		},
	);

	it.each(["default", "sm"] as const)(
		"keeps %s toggles 40px on mobile",
		(size) => {
			const classes = toggleVariants({ size }).split(" ");

			expect(classes).toContain("max-sm:h-10");
			expect(classes).toContain("max-sm:min-w-10");
		},
	);

	it("leaves xs buttons compact", () => {
		expect(buttonVariants({ size: "xs" })).not.toContain("max-sm:h-10");
	});
});

describe("selected state", () => {
	it("tints and frames the selected toggle", () => {
		render(<Toggle pressed>Bold</Toggle>);

		expect(screen.getByRole("button", { name: "Bold" })).toHaveClass(
			"data-[state=on]:bg-primary/10",
			"dark:data-[state=on]:bg-primary/15",
			"data-[state=on]:text-primary",
			"data-[state=on]:inset-ring",
			"data-[state=on]:inset-ring-primary",
		);
	});

	it("is not overridden with a solid fill anywhere", () => {
		const offenders = Object.entries(sources)
			.filter(([, code]) => /data-\[state=on\]:bg-primary(?![\w/-])/.test(code))
			.map(([path]) => path);

		expect(Object.keys(sources).length).toBeGreaterThan(20);
		expect(offenders).toEqual([]);
	});
});
