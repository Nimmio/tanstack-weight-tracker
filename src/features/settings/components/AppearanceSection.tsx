import { type ReactNode, useEffect, useState } from "react";
import { Card } from "#/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import {
	useSettings,
	useUpdateLocale,
	useUpdateWeightUnit,
	useWeightUnit,
} from "#/features/settings/queries";
import { chooseLocale } from "#/lib/locale-preference";
import { getInitialMode, setThemeMode, type ThemeMode } from "#/lib/theme";
import { m } from "#/paraglide/messages";
import { getLocale } from "#/paraglide/runtime";
import { visibleSections } from "../visible-sections";
import { HeightForm } from "./HeightForm";
import { SettingsSection } from "./SettingsSection";
import { UnitToggle } from "./UnitToggle";

const THEMES: Array<{ value: ThemeMode; label: () => string }> = [
	{ value: "auto", label: m.theme_system },
	{ value: "light", label: m.theme_light },
	{ value: "dark", label: m.theme_dark },
];

type LocaleCode = "en" | "de";

/**
 * One setting: label on the left, control on the right. The control moves to
 * its own line when both do not fit.
 *
 * @param props.label - Visible name of the setting.
 * @param props.children - The control.
 * @returns The row.
 */
function SettingRow({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) {
	return (
		<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
			<p className="text-sm font-medium">{label}</p>
			<div className="ml-auto">{children}</div>
		</div>
	);
}

/**
 * Appearance and units section: weight unit, height, language, and theme.
 * Language and theme apply immediately and therefore show no "saved" toast.
 *
 * @returns The appearance settings section.
 */
export function AppearanceSection() {
	const settings = useSettings();
	const unit = useWeightUnit();
	const updateUnit = useUpdateWeightUnit();
	const updateLocale = useUpdateLocale();
	const [locale, setLocaleState] = useState<LocaleCode>(() =>
		getLocale() === "de" ? "de" : "en",
	);
	const [mode, setMode] = useState<ThemeMode>("auto");

	useEffect(() => {
		setMode(getInitialMode());
	}, []);

	const changeLocale = (next: string) => {
		if (next !== "en" && next !== "de") return;
		setLocaleState(next);
		// Save first because switching reloads the page. Best effort: a failed save
		// must not prevent the switch.
		try {
			updateLocale.mutate({ locale: next });
		} catch {
			// Keep the immediate language switch even if persistence fails.
		}
		chooseLocale(next);
	};

	const changeTheme = (next: string) => {
		if (next !== "auto" && next !== "light" && next !== "dark") return;
		setMode(next);
		setThemeMode(next);
	};

	return (
		<SettingsSection
			id="appearance"
			title={m.settings_appearance_title()}
			description={m.settings_appearance_description()}
		>
			<Card className="gap-0 divide-y py-0">
				<SettingRow label={m.units()}>
					<UnitToggle
						value={unit}
						onChange={(next) => updateUnit.mutate({ weightUnit: next })}
						disabled={updateUnit.isPending}
					/>
				</SettingRow>

				{/* The height is only used for the BMI. */}
				{visibleSections(settings.data).showBmi ? (
					<SettingRow label={m.height_label()}>
						<HeightForm
							initialHeightCm={settings.data?.heightCm ?? null}
							unit={unit}
						/>
					</SettingRow>
				) : null}

				<SettingRow label={m.language()}>
					<ToggleGroup
						type="single"
						value={locale}
						onValueChange={changeLocale}
						aria-label={m.language()}
						size="sm"
					>
						<ToggleGroupItem value="en" aria-label={m.english()}>
							{m.english()}
						</ToggleGroupItem>
						<ToggleGroupItem value="de" aria-label={m.deutsch()}>
							{m.deutsch()}
						</ToggleGroupItem>
					</ToggleGroup>
				</SettingRow>

				<SettingRow label={m.theme()}>
					<ToggleGroup
						type="single"
						value={mode}
						onValueChange={changeTheme}
						aria-label={m.theme()}
						size="sm"
					>
						{THEMES.map((theme) => (
							<ToggleGroupItem key={theme.value} value={theme.value}>
								{theme.label()}
							</ToggleGroupItem>
						))}
					</ToggleGroup>
				</SettingRow>
			</Card>
		</SettingsSection>
	);
}
