import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { formatDecimalInput, parseDecimalInput } from "#/lib/decimal-input";
import { cmToIn, inToCm } from "#/lib/units";
import { localizeValidationMessage } from "#/lib/validation";
import { m } from "#/paraglide/messages";
import { useUpdateHeight } from "../queries";
import { updateHeightSchema, type WeightUnit } from "../schemas";

type HeightFormProps = {
	/** Saved height in centimeters, or null when unset. */
	initialHeightCm: number | null;
	/** Display unit: KG shows centimeters, LB shows feet and inches. */
	unit: WeightUnit;
};

/**
 * Splits centimeters into whole feet and rounded inches for display.
 *
 * @param heightCm - Height in centimeters.
 * @returns Feet and inches strings for the inputs.
 */
function toFeetInches(heightCm: number): { feet: string; inches: string } {
	const totalInches = cmToIn(heightCm);
	let feet = Math.floor(totalInches / 12);
	let inches = Math.round((totalInches - feet * 12) * 10) / 10;
	if (inches >= 12) {
		feet += 1;
		inches = 0;
	}
	return { feet: String(feet), inches: formatDecimalInput(inches) };
}

/**
 * Optional height form for one settings row. Stores centimeters and shows cm or ft/in depending on
 * the user's unit setting. An empty value clears the saved height.
 *
 * @param props.initialHeightCm - Saved height in centimeters.
 * @param props.unit - Display unit selection.
 * @returns The height form.
 */
export function HeightForm({ initialHeightCm, unit }: HeightFormProps) {
	const updateHeight = useUpdateHeight();
	const [cm, setCm] = useState(
		initialHeightCm === null ? "" : formatDecimalInput(initialHeightCm),
	);
	const [feet, setFeet] = useState(() =>
		initialHeightCm === null ? "" : toFeetInches(initialHeightCm).feet,
	);
	const [inches, setInches] = useState(() =>
		initialHeightCm === null ? "" : toFeetInches(initialHeightCm).inches,
	);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (initialHeightCm === null) return;
		setCm(formatDecimalInput(initialHeightCm));
		const parts = toFeetInches(initialHeightCm);
		setFeet(parts.feet);
		setInches(parts.inches);
	}, [initialHeightCm]);

	const submit = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		setError(null);

		let heightCm: number | null = null;
		if (unit === "KG") {
			if (cm.trim() !== "") {
				heightCm = parseDecimalInput(cm);
				if (heightCm === null) {
					setError(m.check_values());
					return;
				}
			}
		} else if (feet.trim() !== "" || inches.trim() !== "") {
			// A single empty field counts as zero, invalid text does not.
			const feetValue = feet.trim() === "" ? 0 : parseDecimalInput(feet);
			const inchesValue = inches.trim() === "" ? 0 : parseDecimalInput(inches);
			if (feetValue === null || inchesValue === null) {
				setError(m.check_values());
				return;
			}
			heightCm = Math.round(inToCm(feetValue * 12 + inchesValue) * 10) / 10;
		}

		const parsed = updateHeightSchema.safeParse({ heightCm });
		if (!parsed.success) {
			setError(
				localizeValidationMessage(
					parsed.error.issues[0]?.message ?? m.check_values(),
				),
			);
			return;
		}

		try {
			await updateHeight.mutateAsync(parsed.data);
			toast.success(m.saved());
		} catch {
			toast.error(m.unable_save());
		}
	};

	return (
		<form
			className="flex flex-col items-end gap-2"
			onSubmit={submit}
			noValidate
		>
			<div className="flex items-center gap-2">
				{unit === "KG" ? (
					<>
						<Label htmlFor="settings-height-cm" className="sr-only">
							{m.height_cm()}
						</Label>
						<Input
							id="settings-height-cm"
							type="text"
							inputMode="decimal"
							className="h-10 w-20 text-right"
							value={cm}
							onChange={(event) => setCm(event.target.value)}
							aria-invalid={Boolean(error)}
							aria-describedby={error ? "settings-height-error" : undefined}
						/>
						<span aria-hidden="true" className="text-sm text-muted-foreground">
							cm
						</span>
					</>
				) : (
					<>
						<Label htmlFor="settings-height-ft" className="sr-only">
							{m.height_ft()}
						</Label>
						<Input
							id="settings-height-ft"
							type="text"
							inputMode="numeric"
							className="h-10 w-12 text-right"
							value={feet}
							onChange={(event) => setFeet(event.target.value)}
							aria-invalid={Boolean(error)}
							aria-describedby={error ? "settings-height-error" : undefined}
						/>
						<span aria-hidden="true" className="text-sm text-muted-foreground">
							ft
						</span>
						<Label htmlFor="settings-height-in" className="sr-only">
							{m.height_in()}
						</Label>
						<Input
							id="settings-height-in"
							type="text"
							inputMode="decimal"
							className="h-10 w-14 text-right"
							value={inches}
							onChange={(event) => setInches(event.target.value)}
							aria-invalid={Boolean(error)}
							aria-describedby={error ? "settings-height-error" : undefined}
						/>
						<span aria-hidden="true" className="text-sm text-muted-foreground">
							in
						</span>
					</>
				)}
				<Button
					type="submit"
					variant="outline"
					className="h-10"
					disabled={updateHeight.isPending}
				>
					{updateHeight.isPending ? m.saving() : m.save()}
				</Button>
			</div>
			{error ? (
				<p
					id="settings-height-error"
					role="alert"
					className="text-sm text-destructive"
				>
					{error}
				</p>
			) : null}
		</form>
	);
}
