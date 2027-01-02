import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NameForm } from "./NameForm";

const mocks = vi.hoisted(() => ({
	updateUser: vi.fn(),
	toastSuccess: vi.fn(),
	toastError: vi.fn(),
}));

vi.mock("#/lib/auth-client", () => ({
	authClient: {
		updateUser: mocks.updateUser,
	},
}));

vi.mock("sonner", () => ({
	toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

describe("NameForm", () => {
	beforeEach(() => {
		mocks.updateUser.mockReset();
		mocks.toastSuccess.mockReset();
		mocks.toastError.mockReset();
	});

	it.each(["", "   "])("rejects a name of %j", (value) => {
		render(<NameForm initialName="Ada" />);

		const input = screen.getByLabelText("Name");
		fireEvent.change(input, { target: { value } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		expect(screen.getByText("Name is required")).toBeInTheDocument();
		expect(input).toHaveAttribute("aria-invalid", "true");
		expect(input).toHaveAttribute("aria-describedby", "settings-name-error");
		expect(mocks.updateUser).not.toHaveBeenCalled();
	});

	it("disables the button while saving", async () => {
		let finishSaving!: (value: unknown) => void;
		mocks.updateUser.mockReturnValue(
			new Promise((resolve) => {
				finishSaving = resolve;
			}),
		);
		render(<NameForm initialName="Ada" />);

		fireEvent.change(screen.getByLabelText("Name"), {
			target: { value: "  Grace  " },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		expect(
			await screen.findByRole("button", { name: "Saving..." }),
		).toBeDisabled();
		expect(mocks.updateUser).toHaveBeenCalledWith({ name: "Grace" });

		finishSaving({});
		await waitFor(() => {
			expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
		});
	});

	it("saves the trimmed name and shows a toast", async () => {
		mocks.updateUser.mockResolvedValue({});
		render(<NameForm initialName="Ada" />);

		const input = screen.getByLabelText("Name");
		fireEvent.change(input, { target: { value: "  Grace Hopper  " } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(mocks.updateUser).toHaveBeenCalledWith({
				name: "Grace Hopper",
			});
		});
		await waitFor(() => {
			expect(mocks.toastSuccess).toHaveBeenCalledWith("Saved");
		});
		expect(input).toHaveValue("Grace Hopper");
	});

	it("does not claim success when the server rejects the name", async () => {
		mocks.updateUser.mockResolvedValue({ data: null, error: { status: 500 } });
		render(<NameForm initialName="Ada" />);

		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(mocks.toastError).toHaveBeenCalledWith("Unable to save");
		});
		expect(mocks.toastSuccess).not.toHaveBeenCalled();
	});

	it("shows an error toast when saving fails", async () => {
		mocks.updateUser.mockRejectedValue(new Error("network"));
		render(<NameForm initialName="Ada" />);

		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(mocks.toastError).toHaveBeenCalledWith("Unable to save");
		});
	});
});
