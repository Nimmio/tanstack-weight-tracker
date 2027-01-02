import { DropdownMenuItem } from "#/components/ui/dropdown-menu";
import { useSignOut } from "#/features/auth/hooks/useSignOut";
import { m } from "#/paraglide/messages";

/**
 * Last item of the account menu.
 *
 * @param props.onSelect - Closes the menu before signing out.
 * @returns The sign-out item.
 */
export function SignOutMenuItem({ onSelect }: { onSelect: () => void }) {
	const signOut = useSignOut();

	return (
		<DropdownMenuItem
			variant="destructive"
			onClick={() => {
				onSelect();
				void signOut();
			}}
		>
			{m.sign_out()}
		</DropdownMenuItem>
	);
}
