import { createFileRoute } from "@tanstack/react-router";
import { AddPhotoButton } from "#/features/photos/components/AddPhotoButton";
import { PhotoCompare } from "#/features/photos/components/PhotoCompare";
import { PhotoGallery } from "#/features/photos/components/PhotoGallery";
import { photosPageQueryOptions } from "#/features/photos/queries";
import { m } from "#/paraglide/messages";

export const Route = createFileRoute("/_authed/photos")({
	loader: async ({ context }) => {
		// First page only; further pages load on demand in the gallery.
		await context.queryClient.ensureInfiniteQueryData(
			photosPageQueryOptions(context.user.id),
		);
	},
	head: () => ({ meta: [{ title: m.title_photos() }] }),
	component: PhotosPage,
});

/**
 * Photo gallery route.
 *
 * @returns The gallery page.
 */
function PhotosPage() {
	return (
		<main id="main" className="page-wrap pb-8 pt-6 sm:pt-8">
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
