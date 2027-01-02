import { Link } from "@tanstack/react-router";
import { ListChecks, X } from "lucide-react";
import { Button } from "#/components/ui/button";
import {
	Card,
	CardAction,
	CardContent,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
import { m } from "#/paraglide/messages";
import {
	dismissNextSteps,
	useNextStepsDismissed,
} from "./useNextStepsDismissed";

const MAX_ONBOARDING_ENTRIES = 3;

type NextStepsCardProps = {
	/** Number of weight entries the user has logged. */
	entryCount: number;
	/** Whether the user already has a goal. */
	hasGoal: boolean;
	/** Whether to suggest adding the height, which is only used for the BMI. */
	showHeightStep?: boolean;
	/** Whether to suggest reminders, which need a server that can send email. */
	showReminderStep?: boolean;
	/** Opens the goal dialog. */
	onOpenGoal: () => void;
};

/**
 * Post-first-entry onboarding card. Visible while the user has 1-3 entries and
 * no goal; dismissal is persisted locally and SSR-safe.
 *
 * @param props.entryCount - Current number of weight entries.
 * @param props.hasGoal - Whether a goal exists.
 * @param props.showHeightStep - Whether to suggest adding the height.
 * @param props.showReminderStep - Whether to suggest email reminders.
 * @param props.onOpenGoal - Opens the goal dialog from the dashboard.
 * @returns The next-steps card, or null when hidden.
 */
export function NextStepsCard({
	entryCount,
	hasGoal,
	showHeightStep = true,
	showReminderStep = true,
	onOpenGoal,
}: NextStepsCardProps) {
	const dismissed = useNextStepsDismissed();

	if (
		dismissed ||
		hasGoal ||
		entryCount === 0 ||
		entryCount > MAX_ONBOARDING_ENTRIES
	) {
		return null;
	}

	return (
		<Card className="border-primary/30 bg-primary/5">
			<CardHeader>
				<CardTitle className="flex items-center gap-2 text-base">
					<ListChecks className="size-4" aria-hidden="true" />
					{m.next_steps_title()}
				</CardTitle>
				<CardAction>
					<Button
						type="button"
						variant="ghost"
						size="icon"
						aria-label={m.next_steps_dismiss()}
						onClick={dismissNextSteps}
					>
						<X className="size-4" aria-hidden="true" />
					</Button>
				</CardAction>
			</CardHeader>
			<CardContent className="space-y-3">
				<p className="text-sm text-muted-foreground">
					{m.next_steps_description()}
				</p>
				<ul className="space-y-2 text-sm">
					<li className="flex flex-wrap items-center justify-between gap-2">
						<span>{m.next_steps_goal()}</span>
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={onOpenGoal}
						>
							{m.set_goal()}
						</Button>
					</li>
					{showHeightStep ? (
						<li className="flex flex-wrap items-center justify-between gap-2">
							<span>{m.next_steps_height()}</span>
							<Link
								to="/settings"
								hash="appearance"
								aria-label={`${m.next_steps_open_settings()}: ${m.next_steps_height()}`}
								className="text-sm font-medium underline"
							>
								{m.next_steps_open_settings()}
							</Link>
						</li>
					) : null}
					{showReminderStep ? (
						<li className="flex flex-wrap items-center justify-between gap-2">
							<span>{m.next_steps_reminder()}</span>
							<Link
								to="/settings"
								hash="reminders"
								aria-label={`${m.next_steps_open_settings()}: ${m.next_steps_reminder()}`}
								className="text-sm font-medium underline"
							>
								{m.next_steps_open_settings()}
							</Link>
						</li>
					) : null}
				</ul>
			</CardContent>
		</Card>
	);
}
