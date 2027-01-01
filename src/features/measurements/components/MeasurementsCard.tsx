import { useState } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { DatePickerField } from "#/components/DatePickerField";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card";
import { type ChartConfig, ChartContainer } from "#/components/ui/chart";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import { useWeightUnit } from "#/features/settings/queries";
import { todayIso } from "#/lib/dates";
import { parseDecimalInput } from "#/lib/decimal-input";
import { formatDate, formatNumber } from "#/lib/format";
import {
	lengthFromDisplay,
	lengthToDisplay,
	lengthUnitSymbol,
} from "#/lib/units";
import { localizeValidationMessage } from "#/lib/validation";
import { m } from "#/paraglide/messages";
import { useMeasurements, useSaveMeasurement } from "../queries";
import {
	isLengthMeasurement,
	type MeasurementType,
	saveMeasurementSchema,
} from "../schemas";
import { MeasurementsList } from "./MeasurementsList";

const TYPES: Array<{ value: MeasurementType; label: () => string }> = [
	{ value: "WAIST", label: m.measurement_type_waist },
	{ value: "CHEST", label: m.measurement_type_chest },
	{ value: "HIP", label: m.measurement_type_hip },
	{ value: "NECK", label: m.measurement_type_neck },
	{ value: "BODY_FAT", label: m.measurement_type_body_fat },
];

/**
 * Body measurements form and per-type trend chart, separate from weight
 * entries. Lengths are entered and displayed in cm or inches per the user's
 * unit setting; body fat is stored and shown as a percentage.
 *
 * @returns The measurements card.
 */
export function MeasurementsCard() {
	const measurements = useMeasurements();
	const saveMeasurement = useSaveMeasurement();
	const unit = useWeightUnit();
	const [type, setType] = useState<MeasurementType>("WAIST");
	const [date, setDate] = useState(todayIso());
	const [value, setValue] = useState("");
	const [error, setError] = useState<string | null>(null);

	const isLength = isLengthMeasurement(type);
	const displayUnit = isLength ? lengthUnitSymbol(unit) : "%";
	const typeLabel = TYPES.find((item) => item.value === type)?.label() ?? "";
	const entries = (measurements.data ?? []).filter(
		(entry) => entry.type === type,
	);
	const existing = entries.find((entry) => entry.date === date);
	const formatValue = (stored: number) =>
		`${formatNumber(isLength ? lengthToDisplay(stored, unit) : stored)} ${displayUnit}`;
	const chartData = entries.map((entry) => ({
		date: entry.date,
		value: isLength ? lengthToDisplay(entry.value, unit) : entry.value,
	}));
	const chartConfig = {
		value: { label: typeLabel, color: "var(--chart-1)" },
	} satisfies ChartConfig;

	const submit = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		setError(null);
		if (value.trim() === "") {
			setError(
				isLength
					? m.measurement_value_length()
					: m.measurement_value_body_fat(),
			);
			return;
		}
		const numeric = parseDecimalInput(value);
		if (numeric === null) {
			setError(
				isLength
					? m.measurement_value_length()
					: m.measurement_value_body_fat(),
			);
			return;
		}
		const canonical = isLength ? lengthFromDisplay(numeric, unit) : numeric;
		const parsed = saveMeasurementSchema.safeParse({
			date,
			type,
			value: canonical,
		});
		if (!parsed.success) {
			setError(
				localizeValidationMessage(
					parsed.error.issues[0]?.message ?? m.measurement_error(),
				),
			);
			return;
		}

		try {
			await saveMeasurement.mutateAsync(parsed.data);
			setValue("");
			toast.success(m.measurement_saved());
		} catch {
			setError(m.measurement_error());
			toast.error(m.measurement_error());
		}
	};

	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-base">{m.measurements_title()}</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">
				<p className="text-sm text-muted-foreground">
					{m.measurements_description()}
				</p>
				{measurements.isError ? (
					<div className="flex flex-wrap items-center gap-3 text-sm">
						<p className="text-muted-foreground">{m.query_error()}</p>
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => {
								void measurements.refetch();
							}}
						>
							{m.retry()}
						</Button>
					</div>
				) : (
					<>
						<ToggleGroup
							type="single"
							size="sm"
							value={type}
							onValueChange={(next) => {
								if (
									next === "WAIST" ||
									next === "CHEST" ||
									next === "HIP" ||
									next === "NECK" ||
									next === "BODY_FAT"
								) {
									setType(next);
									setError(null);
								}
							}}
							aria-label={m.measurements_title()}
							className="flex flex-wrap gap-1"
						>
							{TYPES.map((item) => (
								<ToggleGroupItem
									key={item.value}
									value={item.value}
									className="min-h-10 rounded-md border data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
								>
									{item.label()}
								</ToggleGroupItem>
							))}
						</ToggleGroup>

						<form
							className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
							onSubmit={submit}
							noValidate
						>
							<DatePickerField
								id="measurement-date"
								label={m.date()}
								value={date}
								onChange={setDate}
							/>
							<div className="space-y-2">
								<Label htmlFor="measurement-value">
									{m.measurement_value({ unit: displayUnit })}
								</Label>
								<Input
									id="measurement-value"
									type="text"
									inputMode="decimal"
									value={value}
									onChange={(event) => setValue(event.target.value)}
									aria-invalid={Boolean(error)}
									aria-describedby={
										error ? "measurement-value-error" : undefined
									}
								/>
							</div>
							<Button type="submit" disabled={saveMeasurement.isPending}>
								{saveMeasurement.isPending ? m.saving() : m.save()}
							</Button>
						</form>
						{error ? (
							<p
								id="measurement-value-error"
								role="alert"
								className="text-sm text-destructive"
							>
								{error}
							</p>
						) : null}

						{existing ? (
							<p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
								{m.measurement_already_logged({
									value: formatValue(existing.value),
								})}
							</p>
						) : null}

						{chartData.length === 0 ? (
							<p className="text-sm text-muted-foreground">
								{m.measurements_empty()}
							</p>
						) : (
							<figure
								aria-label={m.measurements_chart_label({ type: typeLabel })}
								className="m-0"
							>
								<ChartContainer
									config={chartConfig}
									className="h-[180px] w-full"
								>
									<LineChart
										data={chartData}
										margin={{ left: 4, right: 12, top: 8 }}
									>
										<CartesianGrid vertical={false} />
										<XAxis
											dataKey="date"
											tickFormatter={(value: string) =>
												formatDate(value, "short")
											}
											tickMargin={8}
											minTickGap={24}
										/>
										<YAxis
											unit={` ${displayUnit}`}
											tickFormatter={(tick: number) =>
												formatNumber(tick, Number.isInteger(tick) ? 0 : 1)
											}
											width={60}
											domain={["auto", "auto"]}
											tickMargin={4}
										/>
										<Line
											dataKey="value"
											type="monotone"
											stroke="var(--color-value)"
											strokeWidth={2}
											dot={{ r: 2 }}
										/>
									</LineChart>
								</ChartContainer>
							</figure>
						)}

						{entries.length > 0 ? (
							<MeasurementsList
								entries={entries}
								typeLabel={typeLabel}
								formatValue={formatValue}
							/>
						) : null}
					</>
				)}
			</CardContent>
		</Card>
	);
}
