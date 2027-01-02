import type { WeightUnit } from "#/features/settings/schemas";
import { formatNumber } from "#/lib/format";
import { unitSymbol } from "#/lib/units";
import { m } from "#/paraglide/messages";
import { type GoalScaleModel, scalePercent } from "../goal-scale";

type Anchor = "start" | "middle" | "end";

type MarkerLabel = {
	key: "goal" | "start";
	text: string;
	value: number;
	x: number;
	anchor: Anchor;
};

/** Labels this close to an end are aligned to it instead of centered. */
const EDGE_PERCENT = 8;
/** Half the width of a label that is aligned to an end. */
const EDGE_LABEL_HALF = 6;
/** Two marker labels closer than this would overlap on a 320px screen. */
const MIN_LABEL_GAP = 20;
/** Tick numbers this close to a marker label are left out. */
const TICK_LABEL_GAP = 12;

const SCALE_TOP = 26;
const SCALE_BOTTOM = 42;

/**
 * Returns the horizontal center of a marker label.
 *
 * @param label - The placed label.
 * @returns The center as a percentage of the scale width.
 */
function labelCenter(label: MarkerLabel): number {
	if (label.anchor === "start") return label.x + EDGE_LABEL_HALF;
	if (label.anchor === "end") return label.x - EDGE_LABEL_HALF;
	return label.x;
}

/**
 * Places the goal and start labels, moving them apart when both values are
 * close together.
 *
 * @param model - The scale.
 * @returns The labels from left to right.
 */
function placeLabels(model: GoalScaleModel): MarkerLabel[] {
	const place = (
		key: MarkerLabel["key"],
		text: string,
		value: number,
	): MarkerLabel => {
		const x = scalePercent(model, value);
		const anchor: Anchor =
			x < EDGE_PERCENT ? "start" : x > 100 - EDGE_PERCENT ? "end" : "middle";
		return { key, text, value, x, anchor };
	};
	const labels = [place("goal", m.goal(), model.goal)];
	if (model.start !== null) {
		labels.push(place("start", m.scale_start(), model.start));
	}
	labels.sort((a, b) => a.value - b.value);

	const [left, right] = labels;
	if (!right || labelCenter(right) - labelCenter(left) >= MIN_LABEL_GAP) {
		return labels;
	}
	const center = Math.min(
		100 - EDGE_LABEL_HALF - MIN_LABEL_GAP,
		Math.max(
			EDGE_LABEL_HALF,
			(labelCenter(left) + labelCenter(right) - MIN_LABEL_GAP) / 2,
		),
	);
	return [
		{ ...left, x: center, anchor: "middle" },
		{ ...right, x: center + MIN_LABEL_GAP, anchor: "middle" },
	];
}

/**
 * Describes the scale for screen readers.
 *
 * @param model - The scale.
 * @param unit - The display unit.
 * @returns The accessible name.
 */
function describeScale(model: GoalScaleModel, unit: WeightUnit): string {
	const format = (value: number) =>
		`${formatNumber(value)} ${unitSymbol(unit)}`;
	const current = format(model.current);
	if (model.band) {
		return m.scale_aria_band({
			current,
			from: format(model.band.from),
			to: format(model.band.to),
		});
	}
	const goal = format(model.goal);
	return model.start === null
		? m.scale_aria_no_start({ current, goal })
		: m.scale_aria({ start: format(model.start), current, goal });
}

type GoalScaleProps = {
	model: GoalScaleModel;
	unit: WeightUnit;
};

/**
 * Scale dial with a needle at the current weight and a flag at the goal. Uses
 * percentage coordinates, so it needs no width measurement.
 *
 * @param props.model - The scale to draw.
 * @param props.unit - The display unit, used for the accessible name.
 * @returns The scale graphic.
 */
export function GoalScale({ model, unit }: GoalScaleProps) {
	const percent = (value: number) => scalePercent(model, value);
	const labels = placeLabels(model);
	const shaded = model.band ?? model.covered;
	const currentX = percent(model.current);
	const goalX = percent(model.goal);
	// The flag points away from the needle so both stay readable side by side.
	const flagDirection = currentX > goalX ? -1 : 1;
	const majorTicks = model.ticks.filter((tick) => tick.major);
	const digits = majorTicks.every((tick) => Number.isInteger(tick.value))
		? 0
		: 1;

	return (
		<div className="px-2">
			<svg
				role="img"
				aria-label={describeScale(model, unit)}
				className="block h-[76px] w-full overflow-visible text-xs tabular-nums"
			>
				{shaded ? (
					<rect
						data-testid="scale-shade"
						x={`${percent(shaded.from)}%`}
						width={`${percent(shaded.to) - percent(shaded.from)}%`}
						y={SCALE_TOP}
						height={SCALE_BOTTOM - SCALE_TOP}
						className="fill-primary/20"
					/>
				) : null}

				{model.ticks.map((tick) => (
					<line
						key={tick.value}
						x1={`${percent(tick.value)}%`}
						x2={`${percent(tick.value)}%`}
						y1={SCALE_TOP}
						y2={tick.major ? SCALE_BOTTOM : SCALE_TOP + 8}
						className={
							tick.major
								? "stroke-muted-foreground"
								: "stroke-muted-foreground/50"
						}
						strokeWidth={tick.major ? 1.5 : 1}
					/>
				))}

				{majorTicks
					.filter((tick) =>
						labels.every(
							(label) =>
								Math.abs(percent(tick.value) - labelCenter(label)) >=
								TICK_LABEL_GAP,
						),
					)
					.map((tick) => (
						<text
							key={tick.value}
							data-testid="scale-tick-label"
							x={`${percent(tick.value)}%`}
							y={57}
							textAnchor="middle"
							className="fill-muted-foreground"
						>
							{formatNumber(tick.value, digits)}
						</text>
					))}

				{model.start !== null ? (
					<line
						x1={`${percent(model.start)}%`}
						x2={`${percent(model.start)}%`}
						y1={SCALE_TOP - 4}
						y2={SCALE_BOTTOM}
						className="stroke-foreground"
						strokeWidth={2}
					/>
				) : null}

				<svg x={`${goalX}%`} aria-hidden="true" className="overflow-visible">
					<line
						y1={0}
						y2={SCALE_BOTTOM}
						className="stroke-foreground"
						strokeWidth={2}
					/>
					<path
						d={`M0 0 L${flagDirection * 10} 4.5 L0 9 Z`}
						className="fill-foreground"
					/>
				</svg>

				<svg x={`${currentX}%`} aria-hidden="true" className="overflow-visible">
					<path
						d={`M-5.5 18 L0 ${SCALE_BOTTOM} L5.5 18 Z`}
						className="fill-primary"
					/>
					<circle cy={16} r={6.5} className="fill-primary" />
				</svg>

				{labels.map((label) => (
					<text
						key={label.key}
						data-testid={`scale-label-${label.key}`}
						textAnchor={label.anchor}
						className="fill-foreground font-medium"
					>
						<tspan x={`${label.x}%`} y={57}>
							{formatNumber(label.value)}
						</tspan>
						<tspan x={`${label.x}%`} y={73}>
							{label.text}
						</tspan>
					</text>
				))}
			</svg>
		</div>
	);
}
