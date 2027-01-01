import {
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AddPhotoDialog } from "./AddPhotoDialog";

const mocks = vi.hoisted(() => ({
	onOpenChange: vi.fn(),
	confirm: vi.fn(),
	invalidateQueries: vi.fn(),
	toastError: vi.fn(),
}));

vi.mock("@tanstack/react-query", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@tanstack/react-query")>();
	return {
		...actual,
		useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries }),
	};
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
	toast: { success: vi.fn(), error: mocks.toastError },
}));

describe("AddPhotoDialog", () => {
	beforeEach(() => {
		mocks.onOpenChange.mockReset();
		mocks.confirm.mockReset();
		mocks.invalidateQueries.mockReset();
		mocks.invalidateQueries.mockResolvedValue(undefined);
		mocks.toastError.mockReset();
	});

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
		expect(mocks.invalidateQueries).toHaveBeenCalled();
	});

	it("ignores close requests while an upload is in flight", async () => {
		let resolveConfirm: ((value: unknown) => void) | undefined;
		mocks.confirm.mockImplementation(
			() =>
				new Promise((resolve) => {
					resolveConfirm = resolve;
				}),
		);
		render(<AddPhotoDialog open onOpenChange={mocks.onOpenChange} />);

		const file = new File(["image"], "progress.png", {
			type: "image/png",
		});
		const input = document.querySelector<HTMLInputElement>("#photo-file");
		if (!input) {
			throw new Error("photo input missing");
		}
		fireEvent.change(input, { target: { files: [file] } });
		await screen.findByAltText("Selected photo preview");
		fireEvent.click(screen.getByRole("button", { name: "Upload" }));

		await waitFor(() => {
			expect(mocks.confirm).toHaveBeenCalled();
		});
		expect(screen.getByLabelText("Photo date")).toBeDisabled();
		expect(screen.getByRole("radio", { name: "Front" })).toBeDisabled();
		const dialog = screen.getByRole("dialog");
		fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
		expect(mocks.onOpenChange).not.toHaveBeenCalled();

		resolveConfirm?.({ id: "photo-1" });
		await waitFor(() => {
			expect(mocks.onOpenChange).toHaveBeenCalledWith(false);
		});
	});

	it("removes already-uploaded files after a partial failure", async () => {
		mocks.confirm
			.mockResolvedValueOnce({ id: "photo-1" })
			.mockRejectedValueOnce(new Error("second failed"));
		render(<AddPhotoDialog open onOpenChange={mocks.onOpenChange} />);

		const first = new File(["one"], "first.png", { type: "image/png" });
		const second = new File(["two"], "second.png", { type: "image/png" });
		const input = document.querySelector<HTMLInputElement>("#photo-file");
		if (!input) {
			throw new Error("photo input missing");
		}
		fireEvent.change(input, { target: { files: [first, second] } });
		expect(
			await screen.findAllByAltText("Selected photo preview"),
		).toHaveLength(2);
		fireEvent.click(screen.getByRole("button", { name: "Upload" }));

		expect(await screen.findByRole("alert")).toHaveTextContent("Upload failed");
		expect(mocks.toastError).not.toHaveBeenCalled();
		expect(screen.getAllByAltText("Selected photo preview")).toHaveLength(1);
		expect(mocks.onOpenChange).not.toHaveBeenCalledWith(false);
		expect(mocks.invalidateQueries).toHaveBeenCalled();
	});

	it("clears the inline upload error after the dialog closes", async () => {
		mocks.confirm.mockRejectedValue(new Error("raw server detail"));
		const { rerender } = render(
			<AddPhotoDialog open onOpenChange={mocks.onOpenChange} />,
		);

		const file = new File(["image"], "progress.png", { type: "image/png" });
		const input = document.querySelector<HTMLInputElement>("#photo-file");
		if (!input) {
			throw new Error("photo input missing");
		}
		fireEvent.change(input, { target: { files: [file] } });
		await screen.findByAltText("Selected photo preview");
		fireEvent.click(screen.getByRole("button", { name: "Upload" }));

		expect(await screen.findByRole("alert")).toHaveTextContent("Upload failed");
		expect(screen.queryByText("raw server detail")).not.toBeInTheDocument();

		rerender(<AddPhotoDialog open={false} onOpenChange={mocks.onOpenChange} />);
		await waitFor(() => {
			expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		});
		rerender(<AddPhotoDialog open onOpenChange={mocks.onOpenChange} />);
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
	});
});
