import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import { m } from "#/paraglide/messages";
import type { WeightUnit } from "../schemas";

type UnitToggleProps = {
	value: WeightUnit;
	onChange: (unit: WeightUnit) => void;
	disabled?: boolean;
	ariaLabel?: string;
};

/**
 * Selects the display unit for weights.
 *
 * @param props.value - The active unit.
 * @param props.onChange - Called with the newly selected unit.
 * @param props.disabled - Disables both options.
 * @param props.ariaLabel - Accessible group label.
 * @returns A two-option toggle group.
 */
export function UnitToggle({
	value,
	onChange,
	disabled,
	ariaLabel = m.weight_unit(),
}: UnitToggleProps) {
	return (
		<ToggleGroup
			type="single"
			value={value}
			onValueChange={(next) => {
				if (next === "KG" || next === "LB") {
					onChange(next);
				}
			}}
			disabled={disabled}
			aria-label={ariaLabel}
			size="sm"
		>
			<ToggleGroupItem
				value="KG"
				aria-label={m.kilograms()}
				className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
			>
				kg
			</ToggleGroupItem>
			<ToggleGroupItem
				value="LB"
				aria-label={m.pounds()}
				className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
			>
				lb
			</ToggleGroupItem>
		</ToggleGroup>
	);
}
