import { Columns2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { formatDate } from "#/lib/format";
import { m } from "#/paraglide/messages";
import { usePhotos } from "../queries";

/**
 * Side-by-side comparison of two progress photos.
 *
 * @returns The compare button and its dialog.
 */
export function PhotoCompare() {
	const { data: photos = [] } = usePhotos();
	const [open, setOpen] = useState(false);
	const [leftId, setLeftId] = useState("");
	const [rightId, setRightId] = useState("");

	useEffect(() => {
		if (!open || photos.length < 2) {
			return;
		}
		const ids = new Set(photos.map((photo) => photo.id));
		const nextLeft = ids.has(leftId) ? leftId : (photos[1]?.id ?? "");
		const nextRight = ids.has(rightId) ? rightId : (photos[0]?.id ?? "");
		setLeftId(nextLeft);
		setRightId(nextRight);
	}, [open, photos, leftId, rightId]);

	const left = photos.find((photo) => photo.id === leftId);
	const right = photos.find((photo) => photo.id === rightId);
	const disabled = photos.length < 2;

	return (
		<>
			<Button
				type="button"
				variant="outline"
				size="sm"
				disabled={disabled}
				title={disabled ? m.compare_need_two() : undefined}
				onClick={() => setOpen(true)}
			>
				<Columns2 className="size-4" aria-hidden="true" />
				{m.compare()}
			</Button>

			<Dialog open={open} onOpenChange={setOpen}>
				<DialogContent className="max-w-3xl">
					<DialogHeader>
						<DialogTitle>{m.compare()}</DialogTitle>
						<DialogDescription>{m.compare_hint()}</DialogDescription>
					</DialogHeader>

					<div className="grid grid-cols-2 gap-3">
						<div className="space-y-2">
							<Select value={leftId} onValueChange={setLeftId}>
								<SelectTrigger className="w-full" aria-label={m.photo_a()}>
									<SelectValue placeholder={m.photo_a()} />
								</SelectTrigger>
								<SelectContent>
									{photos.map((photo) => (
										<SelectItem key={photo.id} value={photo.id}>
											{formatDate(photo.takenOn, "medium")}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							{left ? (
								<img
									src={left.url}
									alt={m.photo_alt({ date: formatDate(left.takenOn, "long") })}
									className="aspect-[3/4] w-full rounded-lg border object-cover"
								/>
							) : null}
						</div>

						<div className="space-y-2">
							<Select value={rightId} onValueChange={setRightId}>
								<SelectTrigger className="w-full" aria-label={m.photo_b()}>
									<SelectValue placeholder={m.photo_b()} />
								</SelectTrigger>
								<SelectContent>
									{photos.map((photo) => (
										<SelectItem key={photo.id} value={photo.id}>
											{formatDate(photo.takenOn, "medium")}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							{right ? (
								<img
									src={right.url}
									alt={m.photo_alt({ date: formatDate(right.takenOn, "long") })}
									className="aspect-[3/4] w-full rounded-lg border object-cover"
								/>
							) : null}
						</div>
					</div>
				</DialogContent>
			</Dialog>
		</>
	);
}
