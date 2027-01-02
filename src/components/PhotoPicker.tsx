import { Camera, ImagePlus, X } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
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

/** Stable list key for a chosen file. */
function fileKey(file: File): string {
	return `${file.name}-${file.size}-${file.lastModified}`;
}

type PhotoPickerProps = {
	id: string;
	files: File[];
	onChange: (files: File[]) => void;
	multiple?: boolean;
	disabled?: boolean;
	/** Fields for one photo; the photos are then listed one per row. */
	renderDetails?: (file: File, index: number) => ReactNode;
};

/**
 * Drop zone with previews, validation, and an optional camera shortcut. The
 * parent owns the selected files and decides when to upload them.
 *
 * @param props.id - Id for the file input.
 * @param props.files - Currently selected files.
 * @param props.onChange - Called with valid files or an empty list.
 * @param props.multiple - Allows selecting more than one image.
 * @param props.disabled - Disables the inputs and the remove buttons.
 * @param props.renderDetails - Renders fields beside each preview.
 * @returns The photo picker.
 */
export function PhotoPicker({
	id,
	files,
	onChange,
	multiple = false,
	disabled,
	renderDetails,
}: PhotoPickerProps) {
	const [previewUrls, setPreviewUrls] = useState<string[]>([]);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		const urls = files.map((file) => URL.createObjectURL(file));
		setPreviewUrls(urls);
		return () => {
			for (const url of urls) {
				URL.revokeObjectURL(url);
			}
		};
	}, [files]);

	const accept = (selected: FileList | null) => {
		if (!selected || selected.length === 0) {
			return;
		}
		const valid: File[] = [];
		for (const file of Array.from(selected)) {
			if (!ACCEPTED_TYPES.has(file.type)) {
				setError(m.photo_invalid_type());
				return;
			}
			if (file.size > MAX_BYTES) {
				setError(m.photo_too_large());
				return;
			}
			valid.push(file);
		}
		setError(null);
		onChange(multiple ? [...files, ...valid] : valid.slice(0, 1));
	};

	const removeAt = (index: number) => {
		onChange(files.filter((_, fileIndex) => fileIndex !== index));
		setError(null);
	};

	const removeButton = (index: number, className?: string) => (
		<Button
			type="button"
			variant="secondary"
			size="sm"
			className={className}
			disabled={disabled}
			onClick={() => removeAt(index)}
		>
			<X className="size-4" aria-hidden="true" />
			{m.remove()}
		</Button>
	);

	const showDropzone = files.length === 0 || multiple;

	return (
		<div className="space-y-2">
			{files.length > 0 && renderDetails ? (
				<ul className="space-y-3">
					{files.map((file, index) => (
						<li key={fileKey(file)} className="flex items-start gap-3">
							<img
								src={previewUrls[index]}
								alt={m.photo_preview_alt()}
								decoding="async"
								className="aspect-[3/4] w-24 shrink-0 rounded-lg border object-cover"
							/>
							<div className="min-w-0 flex-1 space-y-2">
								{renderDetails(file, index)}
								{removeButton(index)}
							</div>
						</li>
					))}
				</ul>
			) : files.length > 0 ? (
				<div className={multiple ? "grid grid-cols-2 gap-2" : "relative"}>
					{files.map((file, index) => (
						<div key={fileKey(file)} className="relative">
							<img
								src={previewUrls[index]}
								alt={m.photo_preview_alt()}
								decoding="async"
								className="aspect-[3/4] max-h-56 w-full rounded-lg border object-cover"
							/>
							{removeButton(index, "absolute top-2 right-2")}
						</div>
					))}
				</div>
			) : null}

			{showDropzone ? (
				<label
					htmlFor={id}
					className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-6 text-center transition hover:bg-accent/50"
				>
					<ImagePlus
						className="size-6 text-muted-foreground"
						aria-hidden="true"
					/>
					<span className="text-sm font-medium">
						{files.length > 0 ? m.add_more_photos() : m.choose_photo()}
					</span>
					<span className="text-xs text-muted-foreground">
						{m.photo_formats()}
					</span>
					<input
						id={id}
						type="file"
						accept="image/jpeg,image/png,image/webp,image/heic"
						multiple={multiple}
						className="sr-only"
						disabled={disabled}
						aria-invalid={Boolean(error)}
						aria-describedby={error ? `${id}-error` : undefined}
						onChange={(event) => {
							accept(event.target.files);
							event.target.value = "";
						}}
					/>
				</label>
			) : null}

			{files.length === 0 ? (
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
							aria-invalid={Boolean(error)}
							aria-describedby={error ? `${id}-error` : undefined}
							onChange={(event) => {
								accept(event.target.files);
								event.target.value = "";
							}}
						/>
					</label>
				</Button>
			) : null}

			{error ? (
				<p id={`${id}-error`} role="alert" className="text-sm text-destructive">
					{error}
				</p>
			) : null}
		</div>
	);
}
