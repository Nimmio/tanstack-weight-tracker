import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UnitToggle } from "./UnitToggle";

describe("UnitToggle", () => {
	it("reports the selected unit", () => {
		const onChange = vi.fn();
		render(<UnitToggle value="KG" onChange={onChange} />);

		fireEvent.click(screen.getByRole("radio", { name: "Pounds" }));

		expect(onChange).toHaveBeenCalledWith("LB");
	});

	it("can be disabled", () => {
		render(<UnitToggle value="KG" onChange={vi.fn()} disabled />);

		expect(screen.getByRole("radio", { name: "Kilograms" })).toBeDisabled();
	});
});
