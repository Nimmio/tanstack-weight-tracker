import { Camera, ImagePlus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import { m } from "#/paraglide/messages";

const ACCEPTED_TYPES = new Set([
	"image/jpeg",
	"image/png",
	"image/webp",
	"image/heic",
]);

/** Maximum accepted photo size in bytes. */
const MAX_BYTES = 10 * 1024 * 1024;

type PhotoPickerProps = {
	id: string;
	file: File | null;
	onChange: (file: File | null) => void;
	disabled?: boolean;
};

/**
 * Drop zone with preview, validation, and an optional camera shortcut. The
 * parent owns the selected file and decides when to upload it.
 *
 * @param props.id - Id for the file input.
 * @param props.file - The currently selected file.
 * @param props.onChange - Called with a valid file or null when removed.
 * @param props.disabled - Disables both inputs.
 * @returns The photo picker.
 */
export function PhotoPicker({
	id,
	file,
	onChange,
	disabled,
}: PhotoPickerProps) {
	const [preview, setPreview] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (!file) {
			setPreview(null);
			return;
		}
		const url = URL.createObjectURL(file);
		setPreview(url);
		return () => URL.revokeObjectURL(url);
	}, [file]);

	const accept = (next: File | undefined) => {
		if (!next) {
			return;
		}
		if (!ACCEPTED_TYPES.has(next.type)) {
			setError(m.photo_invalid_type());
			return;
		}
		if (next.size > MAX_BYTES) {
			setError(m.photo_too_large());
			return;
		}
		setError(null);
		onChange(next);
	};

	return (
		<div className="space-y-2">
			{preview ? (
				<div className="relative">
					<img
						src={preview}
						alt={m.photo_preview_alt()}
						className="max-h-56 w-full rounded-lg border object-cover"
					/>
					<Button
						type="button"
						variant="secondary"
						size="sm"
						className="absolute top-2 right-2"
						onClick={() => {
							onChange(null);
							setError(null);
						}}
					>
						<X className="size-4" aria-hidden="true" />
						{m.remove()}
					</Button>
				</div>
			) : (
				<label
					htmlFor={id}
					className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-6 text-center transition hover:bg-accent/50"
				>
					<ImagePlus
						className="size-6 text-muted-foreground"
						aria-hidden="true"
					/>
					<span className="text-sm font-medium">{m.choose_photo()}</span>
					<span className="text-xs text-muted-foreground">
						{m.photo_formats()}
					</span>
					<input
						id={id}
						type="file"
						accept="image/jpeg,image/png,image/webp,image/heic"
						className="sr-only"
						disabled={disabled}
						onChange={(event) => {
							accept(event.target.files?.[0]);
							event.target.value = "";
						}}
					/>
				</label>
			)}

			{!preview ? (
				<Button type="button" variant="outline" size="sm" asChild>
					<label htmlFor={`${id}-camera`} className="sm:hidden">
						<Camera className="size-4" aria-hidden="true" />
						{m.take_photo()}
						<input
							id={`${id}-camera`}
							type="file"
							accept="image/*"
							capture="environment"
							className="sr-only"
							disabled={disabled}
							onChange={(event) => {
								accept(event.target.files?.[0]);
								event.target.value = "";
							}}
						/>
					</label>
				</Button>
			) : null}

			{error ? (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			) : null}
		</div>
	);
}
