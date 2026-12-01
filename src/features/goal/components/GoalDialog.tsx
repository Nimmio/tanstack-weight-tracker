import { Target } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "#/components/ui/dialog";
import { useWeightUnit } from "#/features/settings/queries";
import { m } from "#/paraglide/messages";
import { useGoal, useUpsertGoal } from "../queries";
import { GoalForm } from "./GoalForm";

/**
 * Dialog for creating or editing the user's goal. When no goal exists the
 * trigger reads "Set goal" and the dialog shows a short prompt.
 *
 * @returns The goal dialog trigger and content.
 */
export function GoalDialog() {
	const [open, setOpen] = useState(false);
	const goal = useGoal().data;
	const unit = useWeightUnit();
	const upsert = useUpsertGoal();

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<Button type="button" variant={goal ? "outline" : "default"} size="sm">
					<Target className="size-4" aria-hidden="true" />
					{goal ? m.edit_goal() : m.set_goal()}
				</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{goal ? m.edit_goal() : m.set_goal()}</DialogTitle>
					<DialogDescription>
						{goal
							? "Update your target weight or target date."
							: "Choose a target weight to track your progress."}
					</DialogDescription>
				</DialogHeader>
				<GoalForm
					unit={unit}
					initialValues={goal ?? undefined}
					isSubmitting={upsert.isPending}
					onCancel={() => setOpen(false)}
					onSubmit={async (values) => {
						await upsert.mutateAsync(values);
						toast.success("Goal saved");
						setOpen(false);
					}}
				/>
			</DialogContent>
		</Dialog>
	);
}
