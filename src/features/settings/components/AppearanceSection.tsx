import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card";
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
			<Card>
				<CardHeader>
					<CardTitle className="text-base">{m.units()}</CardTitle>
				</CardHeader>
				<CardContent>
					<UnitToggle
						value={unit}
						onChange={(next) => updateUnit.mutate({ weightUnit: next })}
						disabled={updateUnit.isPending}
					/>
				</CardContent>
			</Card>

			{/* The height is only used for the BMI. */}
			{visibleSections(settings.data).showBmi ? (
				<Card>
					<CardHeader>
						<CardTitle className="text-base">{m.height_label()}</CardTitle>
					</CardHeader>
					<CardContent>
						<HeightForm
							initialHeightCm={settings.data?.heightCm ?? null}
							unit={unit}
						/>
					</CardContent>
				</Card>
			) : null}

			<Card>
				<CardHeader>
					<CardTitle className="text-base">{m.language()}</CardTitle>
				</CardHeader>
				<CardContent>
					<ToggleGroup
						type="single"
						value={locale}
						onValueChange={changeLocale}
						aria-label={m.language()}
						size="sm"
					>
						<ToggleGroupItem
							value="en"
							aria-label={m.english()}
							className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
						>
							{m.english()}
						</ToggleGroupItem>
						<ToggleGroupItem
							value="de"
							aria-label={m.deutsch()}
							className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
						>
							{m.deutsch()}
						</ToggleGroupItem>
					</ToggleGroup>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">{m.theme()}</CardTitle>
				</CardHeader>
				<CardContent>
					<ToggleGroup
						type="single"
						value={mode}
						onValueChange={changeTheme}
						aria-label={m.theme()}
						size="sm"
					>
						{THEMES.map((theme) => (
							<ToggleGroupItem
								key={theme.value}
								value={theme.value}
								className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
							>
								{theme.label()}
							</ToggleGroupItem>
						))}
					</ToggleGroup>
				</CardContent>
			</Card>
		</SettingsSection>
	);
}
