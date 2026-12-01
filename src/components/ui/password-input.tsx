import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { Input } from "#/components/ui/input";
import { m } from "#/paraglide/messages";

type PasswordInputProps = Omit<React.ComponentProps<typeof Input>, "type">;

/**
 * Password field with a show/hide toggle.
 *
 * @param props - Standard input props.
 * @returns The password input with a visibility button.
 */
export function PasswordInput(props: PasswordInputProps) {
	const [visible, setVisible] = useState(false);

	return (
		<div className="relative">
			<Input
				{...props}
				type={visible ? "text" : "password"}
				className="pr-10"
			/>
			<button
				type="button"
				onClick={() => setVisible((current) => !current)}
				aria-label={visible ? m.hide_password() : m.show_password()}
				className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
			>
				{visible ? (
					<EyeOff className="size-4" aria-hidden="true" />
				) : (
					<Eye className="size-4" aria-hidden="true" />
				)}
			</button>
		</div>
	);
}
