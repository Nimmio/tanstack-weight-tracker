import { createFileRoute } from "@tanstack/react-router";
import { AddPhotoButton } from "#/features/photos/components/AddPhotoButton";
import { PhotoCompare } from "#/features/photos/components/PhotoCompare";
import { PhotoGallery } from "#/features/photos/components/PhotoGallery";
import { photosQueryOptions } from "#/features/photos/queries";
import { m } from "#/paraglide/messages";

export const Route = createFileRoute("/_authed/photos")({
	loader: async ({ context }) => {
		await context.queryClient.ensureQueryData(
			photosQueryOptions(context.user.id),
		);
	},
	head: () => ({ meta: [{ title: "Photos · Weight Tracker" }] }),
	component: PhotosPage,
});

/**
 * Photo gallery route.
 *
 * @returns The gallery page.
 */
function PhotosPage() {
	return (
		<main id="main" className="page-wrap px-4 pb-8 pt-10">
			<header className="mb-6 flex flex-wrap items-center justify-between gap-3">
				<h1 className="display-title text-3xl font-bold text-foreground">
					{m.progress_gallery()}
				</h1>
				<div className="flex flex-wrap items-center gap-2">
					<PhotoCompare />
					<AddPhotoButton />
				</div>
			</header>
			<PhotoGallery />
		</main>
	);
}
