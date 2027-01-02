import { useState } from "react";
import { toast } from "sonner";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "#/components/ui/alert-dialog";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import { withStartWeight } from "#/features/progress/goal-scale";
import { useWeightUnit } from "#/features/settings/queries";
import type { WeightUnit } from "#/features/settings/schemas";
import { useWeights } from "#/features/weights/queries";
import { useFocusReturn } from "#/hooks/use-focus-return";
import { formatIsoDate } from "#/lib/dates";
import { formatDate } from "#/lib/format";
import { toSafeErrorMessage } from "#/lib/safe-errors";
import { formatWeight } from "#/lib/units";
import { m } from "#/paraglide/messages";
import {
	useEndGoal,
	useGoal,
	useGoals,
	useStartNewGoal,
	useUpsertGoal,
} from "../queries";
import type { GoalDto } from "../server/goal.repo";
import { GoalForm } from "./GoalForm";

/**
 * Returns the localized label for a goal type.
 *
 * @param type - Goal phase type.
 * @returns Display label.
 */
function goalTypeLabel(type: GoalDto["type"]): string {
	if (type === "BULK") return m.goal_type_bulk();
	if (type === "MAINTAIN") return m.goal_type_maintain();
	return m.goal_type_cut();
}

/**
 * Formats a history row's goal target and band.
 *
 * @param goal - Goal history row.
 * @param unit - Display unit.
 * @returns Target text.
 */
function goalTargetText(goal: GoalDto, unit: WeightUnit): string {
	if (goal.type === "MAINTAIN" && goal.bandKg !== null) {
		return `${formatWeight(goal.targetWeightKg, unit)} ± ${formatWeight(goal.bandKg, unit)}`;
	}
	return formatWeight(goal.targetWeightKg, unit);
}

/**
 * Formats the user's local calendar day of a timestamp. Its UTC date can be a
 * day off.
 *
 * @param timestamp - ISO 8601 instant.
 * @returns The localized date.
 */
function formatTimestampDate(timestamp: string): string {
	return formatDate(formatIsoDate(new Date(timestamp)), "medium");
}

export type GoalDialogProps = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** When true, completing the active goal and starting a new phase. */
	startNew?: boolean;
};

/**
 * Controlled dialog for creating or editing the user's goal. The page decides
 * which button opens it.
 *
 * @param props.open - Whether the dialog is visible.
 * @param props.onOpenChange - Called when the dialog opens or closes.
 * @param props.startNew - Opens directly in new-phase mode.
 * @returns The goal dialog content.
 */
export function GoalDialog({
	open,
	onOpenChange,
	startNew = false,
}: GoalDialogProps) {
	const goal = useGoal().data;
	const goals = useGoals().data ?? [];
	const unit = useWeightUnit();
	const upsert = useUpsertGoal();
	const startNewGoal = useStartNewGoal();
	const endGoal = useEndGoal();
	const entries = useWeights().data ?? [];
	// The same start the overview counts from, so saving does not change it.
	const knownStart = goal
		? (withStartWeight(goal, entries).startWeightKg ?? undefined)
		: undefined;
	const currentWeight = entries[0]?.weightKg;
	const submitting =
		upsert.isPending || startNewGoal.isPending || endGoal.isPending;
	const { onCloseAutoFocus } = useFocusReturn(open);
	const [phaseMode, setPhaseMode] = useState(false);
	const [wasOpen, setWasOpen] = useState(open);
	const isNewPhase = startNew || phaseMode;

	// Resetting on open covers every way of closing, and the closing dialog does
	// not flash back to the edit form.
	if (open !== wasOpen) {
		setWasOpen(open);
		if (open) setPhaseMode(false);
	}

	const handleEndGoal = async () => {
		try {
			await endGoal.mutateAsync();
		} catch (error) {
			toast.error(toSafeErrorMessage(error, m.unable_save()));
			return;
		}
		toast.success(m.goal_ended());
		onOpenChange(false);
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				className="max-h-[85vh] overflow-y-auto"
				onCloseAutoFocus={onCloseAutoFocus}
			>
				<DialogHeader>
					<DialogTitle>
						{isNewPhase
							? m.goal_new_title()
							: goal
								? m.edit_goal()
								: m.set_goal()}
					</DialogTitle>
					<DialogDescription>
						{isNewPhase
							? m.goal_new_description()
							: goal
								? m.goal_edit_description()
								: m.goal_create_description()}
					</DialogDescription>
				</DialogHeader>
				{goal && !isNewPhase ? (
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="justify-self-start"
						disabled={submitting}
						onClick={() => setPhaseMode(true)}
					>
						{m.goal_new_phase()}
					</Button>
				) : null}
				<GoalForm
					// Remount so the fields restart with the values of the new mode.
					key={isNewPhase ? "new" : "edit"}
					unit={unit}
					initialValues={isNewPhase ? undefined : (goal ?? undefined)}
					// An existing goal keeps the start it already counts from, so saving
					// it does not reset its progress.
					defaultStartWeightKg={
						goal && !isNewPhase ? knownStart : currentWeight
					}
					currentWeightKg={currentWeight}
					isSubmitting={submitting}
					submitLabel={isNewPhase ? m.goal_start_new_submit() : m.save_goal()}
					onCancel={() => onOpenChange(false)}
					onSubmit={async (values) => {
						if (isNewPhase) {
							await startNewGoal.mutateAsync(values);
						} else {
							await upsert.mutateAsync(values);
						}
						toast.success(m.goal_saved());
						onOpenChange(false);
					}}
				/>

				{goal && !isNewPhase ? (
					<AlertDialog>
						<AlertDialogTrigger asChild>
							<Button
								type="button"
								variant="ghost"
								className="justify-self-start text-muted-foreground"
								disabled={submitting}
							>
								{m.goal_end()}
							</Button>
						</AlertDialogTrigger>
						<AlertDialogContent>
							<AlertDialogHeader>
								<AlertDialogTitle>{m.goal_end()}</AlertDialogTitle>
								<AlertDialogDescription>
									{m.goal_end_description()}
								</AlertDialogDescription>
							</AlertDialogHeader>
							<AlertDialogFooter>
								<AlertDialogCancel>{m.cancel()}</AlertDialogCancel>
								<AlertDialogAction onClick={() => void handleEndGoal()}>
									{m.goal_end()}
								</AlertDialogAction>
							</AlertDialogFooter>
						</AlertDialogContent>
					</AlertDialog>
				) : null}

				{goals.length > 0 ? (
					<section className="space-y-2 border-t pt-4">
						<h2 className="text-sm font-medium">{m.goal_history_title()}</h2>
						<ul className="space-y-2">
							{goals.map((item) => (
								<li
									key={item.id}
									className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
								>
									<div className="space-y-0.5">
										<div className="flex flex-wrap items-center gap-2">
											<span className="font-medium">
												{goalTypeLabel(item.type)}
											</span>
											{item.status === "ACTIVE" ? (
												<Badge variant="secondary">
													{m.goal_history_active()}
												</Badge>
											) : null}
										</div>
										<p className="text-muted-foreground">
											{goalTargetText(item, unit)}
										</p>
										<p className="text-xs text-muted-foreground">
											{item.endedAt
												? m.goal_history_range({
														start: formatTimestampDate(item.createdAt),
														end: formatTimestampDate(item.endedAt),
													})
												: m.goal_history_started({
														start: formatTimestampDate(item.createdAt),
													})}
										</p>
									</div>
								</li>
							))}
						</ul>
					</section>
				) : null}
			</DialogContent>
		</Dialog>
	);
}
