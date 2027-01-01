import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { Skeleton } from "#/components/ui/skeleton";
import { Switch } from "#/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import { m } from "#/paraglide/messages";
import { useReminder, useSaveReminder } from "../queries";
import { reminderTimeSchema } from "../schemas";

const WEEKDAYS = [
	{ value: 1, label: m.weekday_monday },
	{ value: 2, label: m.weekday_tuesday },
	{ value: 3, label: m.weekday_wednesday },
	{ value: 4, label: m.weekday_thursday },
	{ value: 5, label: m.weekday_friday },
	{ value: 6, label: m.weekday_saturday },
	{ value: 7, label: m.weekday_sunday },
];

type ReminderSettingsCardProps = {
	/** Whether outbound email is configured on this server. */
	emailConfigured: boolean;
};

/**
 * Settings card for daily email reminders: enable switch, time, and weekdays.
 * Shows a notice explaining that nothing can be sent until email is configured.
 *
 * @param props.emailConfigured - Whether the server has an email provider.
 * @returns The reminder settings card.
 */
export function ReminderSettingsCard({
	emailConfigured,
}: ReminderSettingsCardProps) {
	const reminder = useReminder();
	const saveReminder = useSaveReminder();
	const [enabled, setEnabled] = useState(false);
	const [timeOfDay, setTimeOfDay] = useState("09:00");
	const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5, 6, 7]);
	const [initialized, setInitialized] = useState(false);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (!reminder.data || initialized) return;
		setEnabled(reminder.data.enabled);
		setTimeOfDay(reminder.data.timeOfDay);
		setWeekdays([...reminder.data.weekdays]);
		setInitialized(true);
	}, [reminder.data, initialized]);

	const timezone =
		Intl.DateTimeFormat().resolvedOptions().timeZone ||
		reminder.data?.timezone ||
		"UTC";

	const submit = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		setError(null);
		if (!reminderTimeSchema.safeParse(timeOfDay).success) {
			setError(m.reminders_time_invalid());
			return;
		}
		try {
			await saveReminder.mutateAsync({
				enabled,
				timeOfDay,
				weekdays,
				timezone,
				channel: "EMAIL",
			});
			toast.success(m.saved());
		} catch {
			toast.error(m.unable_save());
		}
	};

	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-base">{m.reminders_title()}</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">
				<p className="text-sm text-muted-foreground">
					{m.reminders_description()}
				</p>
				{!emailConfigured ? (
					<p className="rounded-md border bg-muted px-3 py-2 text-sm text-muted-foreground">
						{m.reminders_email_not_configured()}
					</p>
				) : null}

				{reminder.isLoading ? (
					<Skeleton className="h-32 w-full" />
				) : reminder.isError ? (
					<div className="flex flex-wrap items-center gap-3 text-sm">
						<p className="text-muted-foreground">{m.query_error()}</p>
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => {
								void reminder.refetch();
							}}
						>
							{m.retry()}
						</Button>
					</div>
				) : (
					<form className="space-y-4" onSubmit={submit} noValidate>
						<label
							htmlFor="reminder-enabled"
							className={`flex min-h-10 items-center gap-2 text-sm font-medium ${
								emailConfigured ? "cursor-pointer" : "cursor-not-allowed"
							}`}
						>
							<Switch
								id="reminder-enabled"
								checked={enabled}
								onCheckedChange={setEnabled}
								disabled={!emailConfigured}
							/>
							{m.reminders_enabled()}
						</label>

						<div className="space-y-2">
							<Label htmlFor="reminder-time">{m.reminders_time()}</Label>
							<Input
								id="reminder-time"
								type="time"
								value={timeOfDay}
								onChange={(event) => {
									setTimeOfDay(event.target.value);
									setError(null);
								}}
								disabled={!emailConfigured}
								aria-invalid={Boolean(error)}
								aria-describedby={error ? "reminder-time-error" : undefined}
								className="min-h-10 w-36"
							/>
							{error ? (
								<p
									id="reminder-time-error"
									role="alert"
									className="text-sm text-destructive"
								>
									{error}
								</p>
							) : null}
						</div>

						<div className="space-y-2">
							<p className="text-sm font-medium">{m.reminders_weekdays()}</p>
							<ToggleGroup
								type="multiple"
								value={weekdays.map(String)}
								disabled={!emailConfigured}
								onValueChange={(values) => {
									const next = values
										.map(Number)
										.filter((day) => day >= 1 && day <= 7)
										.sort((a, b) => a - b);
									// Keep at least one weekday selected.
									if (next.length > 0) {
										setWeekdays(next);
									}
								}}
								aria-label={m.reminders_weekdays()}
								spacing={1}
								className="flex-wrap"
							>
								{WEEKDAYS.map((day) => (
									<ToggleGroupItem
										key={day.value}
										value={String(day.value)}
										aria-label={day.label()}
										className="min-h-10 rounded-md border data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
									>
										{day.label()}
									</ToggleGroupItem>
								))}
							</ToggleGroup>
							{weekdays.length === 1 ? (
								<p className="text-xs text-muted-foreground">
									{m.reminders_keep_one_day()}
								</p>
							) : null}
							<p className="text-xs text-muted-foreground">
								{m.reminders_timezone_hint({ timezone })}
							</p>
						</div>

						<p className="text-xs text-muted-foreground">
							{m.reminders_save_hint()}
						</p>
						<Button
							type="submit"
							disabled={saveReminder.isPending || !emailConfigured}
						>
							{saveReminder.isPending ? m.saving() : m.save()}
						</Button>
					</form>
				)}
			</CardContent>
		</Card>
	);
}
