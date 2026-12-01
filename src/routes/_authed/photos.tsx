import { createFileRoute } from "@tanstack/react-router";
import { PhotoGallery } from "#/features/photos/components/PhotoGallery";
import { photosQueryOptions } from "#/features/photos/queries";
import { m } from "#/paraglide/messages";

export const Route = createFileRoute("/_authed/photos")({
	loader: async ({ context }) => {
		await context.queryClient.ensureQueryData(
			photosQueryOptions(context.user.id),
		);
	},
	component: PhotosPage,
});

/**
 * Photo gallery route.
 *
 * @returns The gallery page.
 */
function PhotosPage() {
	return (
		<main className="page-wrap px-4 pb-8 pt-10">
			<header className="mb-6">
				<p className="island-kicker mb-2">Photos</p>
				<h1 className="display-title text-3xl font-bold text-[var(--sea-ink)]">
					{m.progress_gallery()}
				</h1>
			</header>
			<PhotoGallery />
		</main>
	);
}
