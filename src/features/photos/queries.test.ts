import { describe, expect, it, vi } from "vitest";
import { photosQueryOptions } from "./queries";

const SIGNED_PHOTO_URL_TTL_MS = 5 * 60 * 1000;

vi.mock("#/lib/auth-client", () => ({
	authClient: {
		useSession: () => ({ data: { user: { id: "user-a" } }, isPending: false }),
	},
}));

vi.mock("./server/photos", () => ({
	listPhotos: vi.fn(),
	removePhoto: vi.fn(),
	updatePhotoDate: vi.fn(),
}));

describe("photosQueryOptions", () => {
	it("stays stale well before the 5 minute signed photo URLs expire", () => {
		const options = photosQueryOptions("user-a");

		expect(options.staleTime).toBe(2 * 60 * 1000);
		expect(options.staleTime as number).toBeLessThan(SIGNED_PHOTO_URL_TTL_MS);
	});
});
