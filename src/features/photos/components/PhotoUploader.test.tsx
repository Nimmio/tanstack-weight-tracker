import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { PhotoUploader } from "./PhotoUploader";

const mocks = vi.hoisted(() => ({
	requestUpload: vi.fn(),
	confirmUpload: vi.fn(),
	upload: vi.fn(),
}));

vi.mock("#/lib/auth-client", () => ({
	authClient: {
		useSession: () => ({ data: { user: { id: "user-a" } } }),
	},
}));

vi.mock("#/lib/image", () => ({
	compressImage: vi.fn(async (file: File) => file),
}));

vi.mock("#/lib/upload", () => ({
	uploadFileToS3: mocks.upload,
}));

vi.mock("../server/photos", () => ({
	requestPhotoUpload: mocks.requestUpload,
	confirmPhotoUpload: mocks.confirmUpload,
}));

vi.mock("../queries", () => ({
	photosKeys: { list: (userId: string) => ["photos", userId] },
}));

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
}));

/**
 * Wraps the uploader in a query client provider.
 *
 * @param children - The component under test.
 * @returns The provider tree.
 */
function renderUploader(children: ReactNode) {
	return render(
		<QueryClientProvider client={new QueryClient()}>
			{children}
		</QueryClientProvider>,
	);
}

describe("PhotoUploader", () => {
	beforeAll(() => {
		Object.defineProperty(URL, "createObjectURL", {
			writable: true,
			value: vi.fn(() => "blob:preview"),
		});
		Object.defineProperty(URL, "revokeObjectURL", {
			writable: true,
			value: vi.fn(),
		});
	});

	it("requests, uploads, and confirms a photo", async () => {
		mocks.requestUpload.mockResolvedValue({
			key: "users/user-a/photos/new.jpg",
			url: "https://signed.example/put",
		});
		mocks.upload.mockImplementation(
			async (
				_url: string,
				_file: File,
				onProgress?: (value: number) => void,
			) => {
				onProgress?.(55);
			},
		);
		mocks.confirmUpload.mockResolvedValue({ id: "photo-1" });
		const onUploaded = vi.fn();
		renderUploader(
			<PhotoUploader takenOn="2026-01-01" onUploaded={onUploaded} />,
		);

		const file = new File(["image"], "progress.jpg", { type: "image/jpeg" });
		const input =
			document.querySelector<HTMLInputElement>('input[type="file"]');
		expect(input).not.toBeNull();
		fireEvent.change(input as HTMLInputElement, { target: { files: [file] } });

		await waitFor(() => {
			expect(mocks.requestUpload).toHaveBeenCalledWith({
				data: { contentType: "image/jpeg", sizeBytes: file.size },
			});
		});
		expect(mocks.upload).toHaveBeenCalledWith(
			"https://signed.example/put",
			file,
			expect.any(Function),
		);
		await waitFor(() => {
			expect(mocks.confirmUpload).toHaveBeenCalledWith({
				data: {
					key: "users/user-a/photos/new.jpg",
					takenOn: "2026-01-01",
					contentType: "image/jpeg",
					sizeBytes: file.size,
					weightEntryId: null,
				},
			});
		});
		expect(onUploaded).toHaveBeenCalled();
	});

	it("rejects unsupported files before asking for an upload URL", async () => {
		renderUploader(<PhotoUploader takenOn="2026-01-01" />);

		const file = new File(["text"], "notes.txt", { type: "text/plain" });
		const input =
			document.querySelector<HTMLInputElement>('input[type="file"]');
		fireEvent.change(input as HTMLInputElement, { target: { files: [file] } });

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"JPEG, PNG, WebP, or HEIC",
		);
		expect(mocks.requestUpload).not.toHaveBeenCalled();
	});
});
