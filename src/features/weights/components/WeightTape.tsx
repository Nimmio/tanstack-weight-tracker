import { cn } from "cn";
import { useRef, useState } from "react";
import type { WeightUnit } from "#/features/settings/schemas";
import {
	TAPE_STEP_PX,
	type TapeTick,
	tapeBounds,
	tapeTicks,
	tapeValueAfterDrag,
} from "../tape";

type WeightTapeProps = {
	value: number;
	unit: WeightUnit;
	disabled?: boolean;
	onChange: (value: number) => void;
};

const TICK_TOP = 10;
const TICKS: Record<TapeTick["kind"], { length: number; className: string }> = {
	major: { length: 32, className: "stroke-foreground stroke-2" },
	half: { length: 22, className: "stroke-muted-foreground" },
	minor: { length: 14, className: "stroke-muted-foreground/60" },
};

/**
 * Measuring tape that sets the weight by dragging. It is hidden from assistive
 * technology and has no tab stop: the text field next to it sets the same
 * value more precisely and supports the arrow keys.
 *
 * Vertical swipes stay with the browser so the form still scrolls; when the
 * browser takes over a gesture, the value from its start is restored.
 *
 * @param props.value - Value under the needle, in the display unit.
 * @param props.unit - The user's display unit.
 * @param props.disabled - Ignores dragging, for example while saving.
 * @param props.onChange - Called with the new value during a drag.
 * @returns The draggable tape.
 */
export function WeightTape({
	value,
	unit,
	disabled = false,
	onChange,
}: WeightTapeProps) {
	const drag = useRef<{
		pointerId: number;
		startX: number;
		startValue: number;
		value: number;
	} | null>(null);
	// Distance to the nearest step, so the tape sticks to the finger.
	const [restPx, setRestPx] = useState(0);
	const bounds = tapeBounds(unit);

	const emit = (next: number) => {
		if (!drag.current || next === drag.current.value) return;
		drag.current.value = next;
		onChange(next);
	};

	const endDrag = (event: React.PointerEvent, restore: boolean) => {
		if (drag.current?.pointerId !== event.pointerId) return;
		if (restore) emit(drag.current.startValue);
		drag.current = null;
		setRestPx(0);
	};

	return (
		<div
			data-slot="weight-tape"
			data-vaul-no-drag=""
			aria-hidden="true"
			className={cn(
				"relative h-[76px] touch-pan-y overflow-hidden rounded-lg bg-muted select-none",
				disabled ? "opacity-50" : "cursor-ew-resize",
			)}
			onPointerDown={(event) => {
				if (disabled || drag.current || event.button !== 0) return;
				event.currentTarget.setPointerCapture(event.pointerId);
				drag.current = {
					pointerId: event.pointerId,
					startX: event.clientX,
					startValue: value,
					value,
				};
			}}
			onPointerMove={(event) => {
				const current = drag.current;
				if (disabled || current?.pointerId !== event.pointerId) return;
				const deltaX = event.clientX - current.startX;
				const next = tapeValueAfterDrag(current.startValue, deltaX, bounds);
				const movedPx =
					Math.round((current.startValue - next) * 10) * TAPE_STEP_PX;
				const half = TAPE_STEP_PX / 2;
				setRestPx(Math.max(-half, Math.min(half, deltaX - movedPx)));
				emit(next);
			}}
			onPointerUp={(event) => endDrag(event, false)}
			onPointerCancel={(event) => endDrag(event, true)}
		>
			<svg
				aria-hidden="true"
				width="1"
				height="76"
				className="pointer-events-none absolute top-0 left-1/2 overflow-visible"
			>
				<g transform={`translate(${restPx} 0)`}>
					{tapeTicks(value)
						.filter(
							(tick) => tick.value >= bounds.min && tick.value <= bounds.max,
						)
						.map((tick) => (
							<g key={tick.value} transform={`translate(${tick.offsetPx} 0)`}>
								<line
									y1={TICK_TOP}
									y2={TICK_TOP + TICKS[tick.kind].length}
									className={TICKS[tick.kind].className}
								/>
								{tick.kind === "major" ? (
									<text
										y={64}
										textAnchor="middle"
										className="fill-foreground text-base font-semibold tabular-nums"
									>
										{tick.value}
									</text>
								) : null}
							</g>
						))}
				</g>
				<path d="M-4 10 L0 52 L4 10 Z" className="fill-primary" />
				<circle cy="10" r="7" className="fill-primary" />
			</svg>
		</div>
	);
}
