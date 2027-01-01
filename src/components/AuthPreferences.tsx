import { Languages, MoonStar } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import { chooseLocale } from "#/lib/locale-preference";
import { getInitialMode, setThemeMode, type ThemeMode } from "#/lib/theme";
import { m } from "#/paraglide/messages";
import { getLocale } from "#/paraglide/runtime";

const THEME_LABELS: Record<ThemeMode, () => string> = {
	auto: m.theme_system,
	light: m.theme_light,
	dark: m.theme_dark,
};

/**
 * Compact language and theme controls for the auth screens.
 *
 * @returns The two preference menus.
 */
export function AuthPreferences() {
	const [mode, setMode] = useState<ThemeMode>("auto");

	useEffect(() => {
		setMode(getInitialMode());
	}, []);

	const changeTheme = (value: string) => {
		const next = value as ThemeMode;
		setMode(next);
		setThemeMode(next);
	};

	return (
		<div className="flex items-center justify-center gap-2">
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button type="button" variant="ghost" size="sm">
						<Languages className="size-4" aria-hidden="true" />
						{getLocale() === "de" ? m.deutsch() : m.english()}
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="center">
					<DropdownMenuRadioGroup
						value={getLocale()}
						onValueChange={(value) => {
							chooseLocale(value as "en" | "de");
						}}
					>
						<DropdownMenuRadioItem value="en">
							{m.english()}
						</DropdownMenuRadioItem>
						<DropdownMenuRadioItem value="de">
							{m.deutsch()}
						</DropdownMenuRadioItem>
					</DropdownMenuRadioGroup>
				</DropdownMenuContent>
			</DropdownMenu>

			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button type="button" variant="ghost" size="sm">
						<MoonStar className="size-4" aria-hidden="true" />
						{THEME_LABELS[mode]()}
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="center">
					<DropdownMenuRadioGroup value={mode} onValueChange={changeTheme}>
						<DropdownMenuRadioItem value="auto">
							{m.theme_system()}
						</DropdownMenuRadioItem>
						<DropdownMenuRadioItem value="light">
							{m.theme_light()}
						</DropdownMenuRadioItem>
						<DropdownMenuRadioItem value="dark">
							{m.theme_dark()}
						</DropdownMenuRadioItem>
					</DropdownMenuRadioGroup>
				</DropdownMenuContent>
			</DropdownMenu>
		</div>
	);
}
