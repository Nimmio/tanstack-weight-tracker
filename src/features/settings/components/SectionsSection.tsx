import { toast } from "sonner";
import { Card, CardContent } from "#/components/ui/card";
import { Switch } from "#/components/ui/switch";
import { m } from "#/paraglide/messages";
import { useSettings, useUpdateSections } from "../queries";
import type { SectionKey } from "../schemas";
import { visibleSections } from "../visible-sections";
import { SettingsSection } from "./SettingsSection";

const SECTIONS: Array<{
	key: SectionKey;
	label: () => string;
	hint: () => string;
}> = [
	{ key: "showBmi", label: m.bmi, hint: m.sections_bmi_hint },
	{ key: "showStreak", label: m.streak, hint: m.sections_streak_hint },
	{
		key: "showWeekSummary",
		label: m.week_summary_title,
		hint: m.sections_week_summary_hint,
	},
	{
		key: "showMeasurements",
		label: m.measurements_title,
		hint: m.sections_measurements_hint,
	},
];

/**
 * Switches for the optional parts of the app. Each one saves immediately and
 * only changes what is shown; the data stays.
 *
 * @returns The optional sections settings.
 */
export function SectionsSection() {
	const settings = useSettings();
	const updateSections = useUpdateSections();
	const visible = visibleSections(settings.data);

	return (
		<SettingsSection
			id="sections"
			title={m.settings_sections_title()}
			description={m.settings_sections_description()}
		>
			<Card>
				<CardContent className="divide-y">
					{SECTIONS.map(({ key, label, hint }) => (
						<div
							key={key}
							className="flex min-h-10 items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
						>
							<div>
								<label
									htmlFor={`settings-${key}`}
									className="cursor-pointer text-sm font-medium"
								>
									{label()}
								</label>
								<p
									id={`settings-${key}-hint`}
									className="text-xs text-muted-foreground"
								>
									{hint()}
								</p>
							</div>
							<Switch
								id={`settings-${key}`}
								aria-describedby={`settings-${key}-hint`}
								checked={visible[key]}
								disabled={!settings.data}
								onCheckedChange={(checked) =>
									updateSections.mutate(
										{ [key]: checked },
										{ onError: () => toast.error(m.unable_save()) },
									)
								}
							/>
						</div>
					))}
				</CardContent>
			</Card>
		</SettingsSection>
	);
}
