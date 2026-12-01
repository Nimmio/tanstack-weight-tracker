import { createFileRoute } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { UnitToggle } from "#/features/settings/components/UnitToggle";
import {
	useUpdateWeightUnit,
	useWeightUnit,
} from "#/features/settings/queries";
import { useWeights } from "#/features/weights/queries";
import { authClient } from "#/lib/auth-client";
import { downloadCsv } from "#/lib/csv";
import { getInitialMode, setThemeMode, type ThemeMode } from "#/lib/theme";
import { toDisplay, unitSymbol } from "#/lib/units";
import { m } from "#/paraglide/messages";
import { getLocale, setLocale } from "#/paraglide/runtime";

export const Route = createFileRoute("/_authed/settings")({
	head: () => ({ meta: [{ title: "Settings · Weight Tracker" }] }),
	component: SettingsPage,
});

const THEMES: Array<{ value: ThemeMode; label: () => string }> = [
	{ value: "auto", label: m.theme_system },
	{ value: "light", label: m.theme_light },
	{ value: "dark", label: m.theme_dark },
];

/**
 * Account preferences and data export.
 *
 * @returns The settings page.
 */
function SettingsPage() {
	const { data: session } = authClient.useSession();
	const { data: entries = [] } = useWeights();
	const unit = useWeightUnit();
	const updateUnit = useUpdateWeightUnit();
	const [name, setName] = useState(session?.user.name ?? "");
	const [mode, setMode] = useState<ThemeMode>("auto");

	useEffect(() => {
		setMode(getInitialMode());
	}, []);

	const saveName = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		try {
			await authClient.updateUser({ name });
			toast.success(m.saved());
		} catch {
			toast.error(m.unable_save());
		}
	};

	const exportData = () => {
		const header = ["date", `weight (${unitSymbol(unit)})`, "note"];
		const rows = entries.map((entry) => [
			entry.date,
			String(toDisplay(entry.weightKg, unit)),
			entry.note ?? "",
		]);
		downloadCsv("weight-tracker-data.csv", [header, ...rows]);
	};

	return (
		<main id="main" className="page-wrap max-w-2xl space-y-6 px-4 pt-10 pb-8">
			<h1 className="display-title text-3xl font-bold text-foreground">
				{m.settings()}
			</h1>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">{m.account_name()}</CardTitle>
				</CardHeader>
				<CardContent>
					<form className="flex flex-wrap items-end gap-2" onSubmit={saveName}>
						<div className="min-w-48 flex-1 space-y-2">
							<Label htmlFor="settings-name">{m.account_name()}</Label>
							<Input
								id="settings-name"
								value={name}
								onChange={(event) => setName(event.target.value)}
							/>
						</div>
						<Button type="submit">{m.save()}</Button>
					</form>
				</CardContent>
			</Card>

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

			<Card>
				<CardHeader>
					<CardTitle className="text-base">{m.language()}</CardTitle>
				</CardHeader>
				<CardContent className="flex gap-2">
					<Button
						type="button"
						variant={getLocale() === "en" ? "default" : "outline"}
						size="sm"
						onClick={() => void setLocale("en")}
					>
						{m.english()}
					</Button>
					<Button
						type="button"
						variant={getLocale() === "de" ? "default" : "outline"}
						size="sm"
						onClick={() => void setLocale("de")}
					>
						{m.deutsch()}
					</Button>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">{m.theme()}</CardTitle>
				</CardHeader>
				<CardContent className="flex flex-wrap gap-2">
					{THEMES.map((theme) => (
						<Button
							key={theme.value}
							type="button"
							variant={mode === theme.value ? "default" : "outline"}
							size="sm"
							onClick={() => {
								setMode(theme.value);
								setThemeMode(theme.value);
							}}
						>
							{theme.label()}
						</Button>
					))}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">{m.export_data()}</CardTitle>
				</CardHeader>
				<CardContent>
					<Button type="button" variant="outline" onClick={exportData}>
						<Download className="size-4" aria-hidden="true" />
						{m.export_csv()}
					</Button>
				</CardContent>
			</Card>
		</main>
	);
}
