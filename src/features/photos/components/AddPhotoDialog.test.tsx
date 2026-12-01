import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AddPhotoDialog } from "./AddPhotoDialog";

const mocks = vi.hoisted(() => ({
	onOpenChange: vi.fn(),
	confirm: vi.fn(),
}));

vi.mock("@tanstack/react-query", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@tanstack/react-query")>();
	return { ...actual, useQueryClient: () => ({ invalidateQueries: vi.fn() }) };
});

vi.mock("#/lib/auth-client", () => ({
	authClient: {
		useSession: () => ({ data: { user: { id: "user-a" } } }),
	},
}));

vi.mock("#/lib/image", () => ({
	compressImage: (file: File) => Promise.resolve(file),
}));

vi.mock("#/lib/upload", () => ({
	uploadFileToS3: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../server/photos", () => ({
	requestPhotoUpload: vi
		.fn()
		.mockResolvedValue({ url: "https://signed.example", key: "key" }),
	confirmPhotoUpload: mocks.confirm,
}));

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
}));

describe("AddPhotoDialog", () => {
	it("previews a file and waits for upload confirmation", async () => {
		mocks.confirm.mockResolvedValue({ id: "photo-1" });
		render(<AddPhotoDialog open onOpenChange={mocks.onOpenChange} />);

		expect(screen.getByText("Photo date")).toBeInTheDocument();
		const upload = screen.getByRole("button", { name: "Upload" });
		expect(upload).toBeDisabled();

		const file = new File(["image"], "progress.png", {
			type: "image/png",
		});
		const input = document.querySelector<HTMLInputElement>("#photo-file");
		if (!input) {
			throw new Error("photo input missing");
		}
		fireEvent.change(input, { target: { files: [file] } });

		expect(
			await screen.findByAltText("Selected photo preview"),
		).toBeInTheDocument();
		expect(upload).toBeEnabled();

		fireEvent.click(upload);

		await waitFor(() => {
			expect(mocks.confirm).toHaveBeenCalled();
		});
		expect(mocks.onOpenChange).toHaveBeenCalledWith(false);
	});
});
