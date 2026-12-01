import { toast } from "sonner";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import { useWeightUnit } from "#/features/settings/queries";
import { useWeights } from "#/features/weights/queries";
import { m } from "#/paraglide/messages";
import { useGoal, useUpsertGoal } from "../queries";
import { GoalForm } from "./GoalForm";

export type GoalDialogProps = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
};

/**
 * Controlled dialog for creating or editing the user's goal. The page decides
 * which button opens it.
 *
 * @param props.open - Whether the dialog is visible.
 * @param props.onOpenChange - Called when the dialog opens or closes.
 * @returns The goal dialog content.
 */
export function GoalDialog({ open, onOpenChange }: GoalDialogProps) {
	const goal = useGoal().data;
	const unit = useWeightUnit();
	const upsert = useUpsertGoal();
	const entries = useWeights().data ?? [];
	const oldestWeight = entries[entries.length - 1]?.weightKg;
	const currentWeight = entries[0]?.weightKg;

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{goal ? m.edit_goal() : m.set_goal()}</DialogTitle>
					<DialogDescription>
						{goal ? m.goal_edit_description() : m.goal_create_description()}
					</DialogDescription>
				</DialogHeader>
				<GoalForm
					unit={unit}
					initialValues={goal ?? undefined}
					defaultStartWeightKg={oldestWeight}
					currentWeightKg={currentWeight}
					isSubmitting={upsert.isPending}
					onCancel={() => onOpenChange(false)}
					onSubmit={async (values) => {
						await upsert.mutateAsync(values);
						toast.success(m.goal_saved());
						onOpenChange(false);
					}}
				/>
			</DialogContent>
		</Dialog>
	);
}
