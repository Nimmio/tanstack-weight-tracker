import {
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { formatIsoDate, todayIso } from "#/lib/dates";
import { AppError } from "#/lib/errors";
import { uploadCancelled } from "#/lib/upload";
import { AddPhotoDialog } from "./AddPhotoDialog";

const mocks = vi.hoisted(() => ({
	onOpenChange: vi.fn(),
	confirm: vi.fn(),
	invalidateQueries: vi.fn(),
	toastError: vi.fn(),
	request: vi.fn(),
	put: vi.fn(),
	compress: vi.fn(),
	readDate: vi.fn(),
	update: vi.fn(),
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
	compressImage: mocks.compress,
}));

vi.mock("#/lib/exif-date", () => ({
	readPhotoDate: mocks.readDate,
}));

vi.mock("#/lib/upload", async (importOriginal) => ({
	...(await importOriginal<typeof import("#/lib/upload")>()),
	uploadFileToS3: mocks.put,
}));

vi.mock("../server/photos", () => ({
	requestPhotoUpload: mocks.request,
	confirmPhotoUpload: mocks.confirm,
	updatePhotoDate: mocks.update,
}));

vi.mock("@tanstack/react-router", () => ({
	Link: ({ children }: { children: ReactNode }) => (
		<a href="/login">{children}</a>
	),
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
		mocks.request.mockReset();
		mocks.request.mockResolvedValue({
			url: "https://signed.example",
			key: "key",
		});
		mocks.put.mockReset();
		mocks.put.mockResolvedValue(undefined);
		mocks.compress.mockReset();
		mocks.compress.mockImplementation((file: File) => Promise.resolve(file));
		mocks.readDate.mockReset();
		mocks.readDate.mockResolvedValue(null);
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

	it("keeps the dialog and the selection when the upload is cancelled", async () => {
		hangUpload();
		renderDialog();
		await choose(png("a.png"));
		fireEvent.click(button("Upload"));
		await waitFor(() => expect(mocks.put).toHaveBeenCalled());

		fireEvent.click(button("Cancel upload"));

		expect(await screen.findByRole("status")).toHaveTextContent(
			"Upload cancelled. Your selection is still here.",
		);
		await waitFor(() => expect(button("Upload")).toBeEnabled());
		expect(screen.getAllByAltText("Selected photo preview")).toHaveLength(1);
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		expect(mocks.onOpenChange).not.toHaveBeenCalled();
		expect(mocks.confirm).not.toHaveBeenCalled();
		expect(mocks.invalidateQueries).toHaveBeenCalled();
	});

	it("drops saved photos from the selection when a later one is cancelled", async () => {
		mocks.confirm.mockResolvedValue({ id: "photo-1" });
		mocks.put.mockResolvedValueOnce(undefined);
		hangUpload();
		renderDialog();
		await choose(png("a.png"), png("b.png", "second"));
		fireEvent.click(button("Upload"));
		await waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(2));

		fireEvent.click(button("Cancel upload"));

		await waitFor(() =>
			expect(screen.getAllByAltText("Selected photo preview")).toHaveLength(1),
		);
		expect(mocks.invalidateQueries).toHaveBeenCalled();
	});

	it("stops the upload and closes on the X", async () => {
		hangUpload();
		const view = renderDialog();
		await choose(png("a.png"));
		fireEvent.click(button("Upload"));
		await waitFor(() => expect(mocks.put).toHaveBeenCalled());

		fireEvent.click(button("Close"));

		expect(mocks.onOpenChange).toHaveBeenCalledWith(false);
		expect(uploadSignal().aborted).toBe(true);
		view.rerender(
			<AddPhotoDialog open={false} onOpenChange={mocks.onOpenChange} />,
		);
		view.rerender(<AddPhotoDialog open onOpenChange={mocks.onOpenChange} />);
		expect(screen.queryByText(/Upload cancelled/)).not.toBeInTheDocument();
	});

	it("ignores taps beside the dialog during an upload", async () => {
		hangUpload();
		renderDialog();
		await choose(png("a.png"));
		fireEvent.click(button("Upload"));
		await waitFor(() => expect(mocks.put).toHaveBeenCalled());

		const overlay = document.querySelector('[data-slot="dialog-overlay"]');
		if (!overlay) throw new Error("overlay missing");
		fireEvent.pointerDown(overlay);
		fireEvent.click(overlay);

		expect(mocks.onOpenChange).not.toHaveBeenCalled();
		expect(uploadSignal().aborted).toBe(false);
	});

	it("aborts the upload when the dialog is removed", async () => {
		hangUpload();
		const view = renderDialog();
		await choose(png("a.png"));
		fireEvent.click(button("Upload"));
		await waitFor(() => expect(mocks.put).toHaveBeenCalled());

		view.unmount();

		expect(uploadSignal().aborted).toBe(true);
	});

	it("does not upload after a cancel while preparing", async () => {
		let finish: ((file: File) => void) | undefined;
		mocks.compress.mockImplementation(
			() =>
				new Promise<File>((resolve) => {
					finish = resolve;
				}),
		);
		renderDialog();
		const file = png("a.png");
		await choose(file);
		fireEvent.click(button("Upload"));
		await waitFor(() => expect(mocks.compress).toHaveBeenCalled());

		fireEvent.click(button("Cancel upload"));
		finish?.(file);

		await waitFor(() => expect(button("Upload")).toBeEnabled());
		expect(mocks.request).not.toHaveBeenCalled();
	});

	it("locks cancel, X, and remove while saving", async () => {
		mocks.confirm.mockReturnValue(new Promise(() => {}));
		renderDialog();
		await choose(png("a.png"));
		fireEvent.click(button("Upload"));
		await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());

		expect(button("Cancel upload")).toBeDisabled();
		expect(button("Close")).toBeDisabled();
		expect(button("Remove")).toBeDisabled();
	});

	it("saves each photo with the date from its file", async () => {
		mocks.confirm.mockResolvedValue({ id: "photo-1" });
		mocks.readDate.mockImplementation((file: File) =>
			Promise.resolve(file.name === "a.png" ? "2026-03-15" : "2026-04-20"),
		);
		renderDialog();
		await choose(png("a.png"), png("b.png"));

		expect(screen.queryByLabelText("Photo date")).not.toBeInTheDocument();
		const first = screen.getByLabelText("Date of photo 1");
		expect(first).toHaveTextContent("Mar 15, 2026");
		expect(first).toHaveAccessibleDescription("Date from the photo");
		expect(screen.getByLabelText("Date of photo 2")).toHaveTextContent(
			"Apr 20, 2026",
		);

		fireEvent.click(button("Upload"));

		await waitFor(() => expect(mocks.confirm).toHaveBeenCalledTimes(2));
		expect(confirmed().map((data) => data.takenOn)).toEqual([
			"2026-03-15",
			"2026-04-20",
		]);
	});

	it("drops the hint once the date was changed", async () => {
		mocks.confirm.mockResolvedValue({ id: "photo-1" });
		mocks.readDate.mockResolvedValue("2026-03-15");
		renderDialog();
		await choose(png("a.png"));
		const field = screen.getByLabelText("Photo date");
		expect(field).toHaveTextContent("March 15, 2026");
		expect(field).toHaveAccessibleDescription("Date from the photo");

		fireEvent.click(field);
		await pickDay("2026-03-10");

		expect(field).toHaveTextContent("March 10, 2026");
		expect(screen.queryByText("Date from the photo")).not.toBeInTheDocument();
		fireEvent.click(button("Upload"));
		await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());
		expect(confirmed()[0].takenOn).toBe("2026-03-10");
	});

	it("uses a date set before choosing for all photos", async () => {
		mocks.confirm.mockResolvedValue({ id: "photo-1" });
		mocks.readDate.mockResolvedValue("2026-03-15");
		renderDialog();
		const now = new Date();
		const chosen = formatIsoDate(
			new Date(now.getFullYear(), now.getMonth() - 1, 12),
		);
		fireEvent.click(screen.getByLabelText("Photo date"));
		fireEvent.click(
			await screen.findByRole("button", { name: /Previous Month/ }),
		);
		await pickDay(chosen);

		await choose(png("a.png"), png("b.png"));

		expect(screen.queryByText("Date from the photo")).not.toBeInTheDocument();
		fireEvent.click(button("Upload"));
		await waitFor(() => expect(mocks.confirm).toHaveBeenCalledTimes(2));
		expect(confirmed().map((data) => data.takenOn)).toEqual([chosen, chosen]);
	});

	it("reads the date before the photo is shrunk", async () => {
		mocks.confirm.mockResolvedValue({ id: "photo-1" });
		renderDialog();
		const file = png("a.png");
		await choose(file);

		expect(mocks.readDate).toHaveBeenCalledWith(file);
		expect(mocks.compress).not.toHaveBeenCalled();
	});

	it("retries with the same prepared file and creation time", async () => {
		mocks.confirm
			.mockRejectedValueOnce(new Error("lost"))
			.mockResolvedValue({ id: "photo-1" });
		renderDialog();
		await choose(png("a.png"));
		fireEvent.click(button("Upload"));
		await screen.findByRole("alert");

		fireEvent.click(button("Upload"));

		await waitFor(() => expect(mocks.onOpenChange).toHaveBeenCalledWith(false));
		const [first, second] = confirmed();
		expect(first.createdAt).toEqual(expect.any(String));
		expect(second.createdAt).toBe(first.createdAt);
		expect(mocks.compress).toHaveBeenCalledTimes(1);
		expect(mocks.put.mock.calls[1][1]).toBe(mocks.put.mock.calls[0][1]);
	});

	it("applies details changed after an answer got lost", async () => {
		// The first attempt was stored, so the server returns that photo again.
		mocks.confirm
			.mockRejectedValueOnce(new Error("connection lost"))
			.mockResolvedValueOnce({
				id: "photo-1",
				takenOn: todayIso(),
				angle: null,
				note: null,
			});
		renderDialog();
		await choose(png("a.png"));
		fireEvent.click(button("Upload"));
		await screen.findByRole("alert");
		fireEvent.click(screen.getByRole("radio", { name: "Side" }));
		fireEvent.click(button("Upload"));

		await waitFor(() => expect(mocks.onOpenChange).toHaveBeenCalledWith(false));
		expect(mocks.update).toHaveBeenCalledExactlyOnceWith({
			data: {
				id: "photo-1",
				takenOn: todayIso(),
				angle: "SIDE",
				note: null,
			},
		});
	});

	it("offers to sign in when the session has expired", async () => {
		mocks.request.mockRejectedValue(
			new AppError("Unauthorized", "UNAUTHORIZED"),
		);
		renderDialog();
		await choose(png("a.png"));
		fireEvent.click(button("Upload"));

		expect(
			await screen.findByRole("link", { name: "Sign in" }),
		).toBeInTheDocument();
	});

	it("shortens the label for photos without an angle", () => {
		renderDialog();

		expect(screen.getByRole("radio", { name: "No angle" })).toHaveTextContent(
			/^No angle$/,
		);
	});
});

function renderDialog() {
	return render(<AddPhotoDialog open onOpenChange={mocks.onOpenChange} />);
}

function png(name: string, content = "image") {
	return new File([content], name, { type: "image/png" });
}

function button(name: string) {
	return within(screen.getByRole("dialog")).getByRole("button", { name });
}

async function choose(...files: File[]) {
	const input = document.querySelector<HTMLInputElement>("#photo-file");
	if (!input) {
		throw new Error("photo input missing");
	}
	fireEvent.change(input, { target: { files } });
	await waitFor(() =>
		expect(screen.getAllByAltText("Selected photo preview")).toHaveLength(
			files.length,
		),
	);
}

/** Makes the next upload hang until its signal cancels it. */
function hangUpload() {
	mocks.put.mockImplementationOnce(
		(_url: string, _file: File, { signal }: { signal: AbortSignal }) =>
			new Promise((_resolve, reject) => {
				signal.addEventListener("abort", () => reject(uploadCancelled()));
			}),
	);
}

function uploadSignal(): AbortSignal {
	return mocks.put.mock.calls[0][2].signal;
}

function confirmed() {
	return mocks.confirm.mock.calls.map((call) => call[0].data);
}

async function pickDay(iso: string) {
	const day = await waitFor(() => {
		const found = document.querySelector(`td[data-day="${iso}"] button`);
		if (!found) throw new Error(`day ${iso} missing`);
		return found;
	});
	fireEvent.click(day);
}
