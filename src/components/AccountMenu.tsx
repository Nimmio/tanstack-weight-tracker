import { Link } from "@tanstack/react-router";
import { Settings } from "lucide-react";
import { useEffect, useState } from "react";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import { useSignOut } from "#/features/auth/hooks/useSignOut";
import {
	useUpdateLocale,
	useUpdateWeightUnit,
	useWeightUnit,
} from "#/features/settings/queries";
import type { WeightUnit } from "#/features/settings/schemas";
import { authClient } from "#/lib/auth-client";
import { chooseLocale } from "#/lib/locale-preference";
import {
	applyThemeMode,
	getInitialMode,
	setThemeMode,
	type ThemeMode,
} from "#/lib/theme";
import { m } from "#/paraglide/messages";
import { getLocale } from "#/paraglide/runtime";

/**
 * Avatar dropdown with the account's preferences: unit, language, theme, and
 * sign out. Replaces the individual header controls.
 *
 * @returns The account menu, or nothing when nobody is signed in.
 */
export function AccountMenu() {
	const { data: session, isPending } = authClient.useSession();
	const signOut = useSignOut();
	const unit = useWeightUnit();
	const updateUnit = useUpdateWeightUnit();
	const updateLocale = useUpdateLocale();
	const [mode, setMode] = useState<ThemeMode>("auto");
	const [open, setOpen] = useState(false);

	useEffect(() => {
		setMode(getInitialMode());
	}, []);

	useEffect(() => {
		if (mode !== "auto") {
			return;
		}

		const media = window.matchMedia("(prefers-color-scheme: dark)");
		const onChange = () => applyThemeMode("auto");

		media.addEventListener("change", onChange);
		return () => media.removeEventListener("change", onChange);
	}, [mode]);

	if (isPending) {
		return (
			<div
				className="size-10 animate-pulse rounded-full bg-muted"
				aria-hidden="true"
			/>
		);
	}

	if (!session?.user) {
		return null;
	}

	const initial = session.user.name?.charAt(0).toUpperCase() || "U";

	const handleThemeChange = (value: string) => {
		const next = value as ThemeMode;
		setMode(next);
		setThemeMode(next);
	};

	return (
		<DropdownMenu open={open} onOpenChange={setOpen}>
			<DropdownMenuTrigger asChild>
				<button
					type="button"
					aria-label={m.account_menu()}
					className="flex size-10 shrink-0 items-center justify-center rounded-full border border-[var(--chip-line)] bg-[var(--chip-bg)] text-sm font-semibold text-foreground transition hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
				>
					{initial}
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-60">
				<DropdownMenuLabel className="font-normal">
					<span className="block truncate text-sm font-medium">
						{session.user.name}
					</span>
					<span className="block truncate text-xs text-muted-foreground">
						{session.user.email}
					</span>
				</DropdownMenuLabel>
				<DropdownMenuSeparator />

				<DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
					{m.units()}
				</DropdownMenuLabel>
				<DropdownMenuRadioGroup
					value={unit}
					onValueChange={(value) => {
						updateUnit.mutate({ weightUnit: value as WeightUnit });
					}}
				>
					<DropdownMenuRadioItem value="KG" disabled={updateUnit.isPending}>
						{m.kilograms()}
					</DropdownMenuRadioItem>
					<DropdownMenuRadioItem value="LB" disabled={updateUnit.isPending}>
						{m.pounds()}
					</DropdownMenuRadioItem>
				</DropdownMenuRadioGroup>

				<DropdownMenuSeparator />
				<DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
					{m.language()}
				</DropdownMenuLabel>
				<DropdownMenuRadioGroup
					value={getLocale()}
					onValueChange={(value) => {
						if (value !== "en" && value !== "de") return;
						// Save first because switching reloads the page. Best effort: a
						// failed save must not prevent the switch.
						try {
							updateLocale.mutate({ locale: value });
						} catch {
							// Keep the immediate language switch even if persistence fails.
						}
						chooseLocale(value);
					}}
				>
					<DropdownMenuRadioItem value="en">
						{m.english()}
					</DropdownMenuRadioItem>
					<DropdownMenuRadioItem value="de">
						{m.deutsch()}
					</DropdownMenuRadioItem>
				</DropdownMenuRadioGroup>

				<DropdownMenuSeparator />
				<DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
					{m.theme()}
				</DropdownMenuLabel>
				<DropdownMenuRadioGroup value={mode} onValueChange={handleThemeChange}>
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

				<DropdownMenuSeparator />
				<DropdownMenuItem asChild>
					<Link to="/settings" className="cursor-pointer">
						<Settings className="size-4" aria-hidden="true" />
						{m.settings()}
					</Link>
				</DropdownMenuItem>
				<DropdownMenuItem
					variant="destructive"
					onClick={() => {
						setOpen(false);
						void signOut();
					}}
				>
					{m.sign_out()}
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
