import { Link } from "@tanstack/react-router";
import { Button } from "#/components/ui/button";
import { useSignOut } from "#/features/auth/hooks/useSignOut";
import { UnitToggle } from "#/features/settings/components/UnitToggle";
import {
	useUpdateWeightUnit,
	useWeightUnit,
} from "#/features/settings/queries";
import { authClient } from "#/lib/auth-client";
import { m } from "#/paraglide/messages";

/**
 * Shows the signed-in user's initial and a sign-out action, or a sign-in link.
 *
 * @returns The account controls for the header.
 */
export default function BetterAuthHeader() {
	const { data: session, isPending } = authClient.useSession();
	const signOut = useSignOut();
	const weightUnit = useWeightUnit();
	const updateUnit = useUpdateWeightUnit();

	if (isPending) {
		return (
			<div className="h-8 w-8 animate-pulse bg-neutral-100 dark:bg-neutral-800" />
		);
	}

	if (session?.user) {
		return (
			<div className="flex items-center gap-2">
				<UnitToggle
					value={weightUnit}
					onChange={(unit) => updateUnit.mutate({ weightUnit: unit })}
					disabled={updateUnit.isPending}
				/>
				<div className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-100 dark:bg-neutral-800">
					<span className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
						{session.user.name?.charAt(0).toUpperCase() || "U"}
					</span>
				</div>
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={() => {
						void signOut();
					}}
				>
					{m.sign_out()}
				</Button>
			</div>
		);
	}

	return (
		<Link
			to="/login"
			className="inline-flex h-8 items-center rounded-md border bg-background px-3 text-sm font-medium shadow-xs transition hover:bg-accent"
		>
			{m.sign_in()}
		</Link>
	);
}
