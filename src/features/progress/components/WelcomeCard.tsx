import { Scale } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import {
	Card,
	CardAction,
	CardContent,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { UnitToggle } from "#/features/settings/components/UnitToggle";
import {
	useUpdateWeightUnit,
	useWeightUnit,
} from "#/features/settings/queries";
import { useCreateWeight } from "#/features/weights/queries";
import { createWeightSchema } from "#/features/weights/schemas";
import { todayIso } from "#/lib/dates";
import { parseDecimalInput } from "#/lib/decimal-input";
import { toSafeErrorMessage } from "#/lib/safe-errors";
import { fromDisplay, unitSymbol } from "#/lib/units";
import { localizeValidationMessage } from "#/lib/validation";
import { m } from "#/paraglide/messages";

/**
 * First-run welcome card with an inline weight input and a unit switcher.
 *
 * @returns The first weight entry card.
 */
export function WelcomeCard() {
	const unit = useWeightUnit();
	const updateUnit = useUpdateWeightUnit();
	const createWeight = useCreateWeight();
	const [weight, setWeight] = useState("");
	const [error, setError] = useState<string | null>(null);

	const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		setError(null);

		const numeric = parseDecimalInput(weight);
		if (numeric === null) {
			setError(m.weight_required({ unit: unitSymbol(unit) }));
			return;
		}
		if (numeric <= 0) {
			setError(m.valid_weight());
			return;
		}

		const parsed = createWeightSchema.safeParse({
			date: todayIso(),
			weightKg: fromDisplay(numeric, unit),
		});
		if (!parsed.success) {
			setError(
				localizeValidationMessage(
					parsed.error.issues[0]?.message ?? m.check_values(),
					unit,
				),
			);
			return;
		}

		try {
			await createWeight.mutateAsync(parsed.data);
			toast.success(m.weight_added());
			setWeight("");
		} catch (submitError) {
			setError(toSafeErrorMessage(submitError, m.unable_save()));
		}
	};

	return (
		<Card className="border-primary/30 bg-primary/5">
			<CardHeader>
				<CardTitle className="flex items-center gap-2 text-lg">
					<Scale className="size-5 shrink-0" aria-hidden="true" />
					{m.welcome_title()}
				</CardTitle>
				<CardAction>
					<UnitToggle
						value={unit}
						onChange={(next) => updateUnit.mutate({ weightUnit: next })}
						disabled={updateUnit.isPending}
					/>
				</CardAction>
			</CardHeader>
			<CardContent className="space-y-3">
				<p className="text-sm text-muted-foreground">{m.welcome_body()}</p>
				<form
					className="flex flex-wrap items-end gap-2"
					onSubmit={handleSubmit}
					noValidate
				>
					<div className="min-w-40 flex-1 space-y-2">
						<Label htmlFor="welcome-weight">
							{m.weight()} ({unitSymbol(unit)})
						</Label>
						<div className="relative">
							<Input
								id="welcome-weight"
								type="text"
								inputMode="decimal"
								value={weight}
								onChange={(event) => setWeight(event.target.value)}
								aria-invalid={Boolean(error)}
								aria-describedby={error ? "welcome-error" : undefined}
								className="h-12 pr-10 text-center text-xl"
							/>
							<span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
								{unitSymbol(unit)}
							</span>
						</div>
						{error ? (
							<p
								id="welcome-error"
								role="alert"
								className="text-sm text-destructive"
							>
								{error}
							</p>
						) : null}
					</div>
					<Button type="submit" disabled={createWeight.isPending}>
						{m.add_weight()}
					</Button>
				</form>
			</CardContent>
		</Card>
	);
}
