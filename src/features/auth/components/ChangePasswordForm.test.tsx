import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "#/lib/errors";
import { ChangePasswordForm } from "./ChangePasswordForm";

const mocks = vi.hoisted(() => ({
	changePassword: vi.fn(),
	toastSuccess: vi.fn(),
}));

vi.mock("../server/account", () => ({
	changePassword: mocks.changePassword,
}));

vi.mock("sonner", () => ({
	toast: { success: mocks.toastSuccess, error: vi.fn() },
}));

describe("ChangePasswordForm", () => {
	beforeEach(() => {
		mocks.changePassword.mockReset();
		mocks.changePassword.mockResolvedValue({ changed: true });
		mocks.toastSuccess.mockReset();
	});

	it("requires matching new passwords", async () => {
		render(<ChangePasswordForm />);

		fireEvent.change(screen.getByLabelText("Current password"), {
			target: { value: "old-correct-horse-battery" },
		});
		fireEvent.change(screen.getByLabelText("New password"), {
			target: { value: "new-correct-horse-battery" },
		});
		fireEvent.change(screen.getByLabelText("Confirm password"), {
			target: { value: "different-password-123" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Change password" }));

		expect(
			await screen.findByText("Passwords do not match"),
		).toBeInTheDocument();
		expect(mocks.changePassword).not.toHaveBeenCalled();
		const confirm = screen.getByLabelText("Confirm password");
		expect(confirm).toHaveAttribute("aria-invalid", "true");
		expect(confirm).toHaveAttribute(
			"aria-describedby",
			"change-password-error",
		);
		expect(confirm).toHaveFocus();
	});

	it("marks and focuses a too-short new password", () => {
		render(<ChangePasswordForm />);

		fireEvent.change(screen.getByLabelText("Current password"), {
			target: { value: "old-correct-horse-battery" },
		});
		fireEvent.change(screen.getByLabelText("New password"), {
			target: { value: "short" },
		});
		fireEvent.change(screen.getByLabelText("Confirm password"), {
			target: { value: "short" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Change password" }));

		const newPassword = screen.getByLabelText("New password");
		expect(newPassword).toHaveAttribute("aria-invalid", "true");
		expect(newPassword).toHaveAttribute(
			"aria-describedby",
			"change-password-error",
		);
		expect(newPassword).toHaveFocus();
		expect(screen.getByRole("alert")).toHaveAttribute(
			"id",
			"change-password-error",
		);
	});

	it("changes the password and passes the revoke option", async () => {
		render(<ChangePasswordForm />);

		fireEvent.change(screen.getByLabelText("Current password"), {
			target: { value: "old-correct-horse-battery" },
		});
		fireEvent.change(screen.getByLabelText("New password"), {
			target: { value: "new-correct-horse-battery" },
		});
		fireEvent.change(screen.getByLabelText("Confirm password"), {
			target: { value: "new-correct-horse-battery" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Change password" }));

		await waitFor(() => {
			expect(mocks.changePassword).toHaveBeenCalledWith({
				data: {
					currentPassword: "old-correct-horse-battery",
					newPassword: "new-correct-horse-battery",
					revokeOtherSessions: true,
				},
			});
		});
		expect(mocks.toastSuccess).toHaveBeenCalledWith("Password updated");
		expect(
			screen.getByRole("switch", { name: "Sign out all other sessions" }),
		).toBeChecked();
	});

	it("shows the wrong-password error from the server", async () => {
		mocks.changePassword.mockRejectedValue(
			new AppError("Invalid password", "INVALID"),
		);
		render(<ChangePasswordForm />);

		fireEvent.change(screen.getByLabelText("Current password"), {
			target: { value: "wrong-password" },
		});
		fireEvent.change(screen.getByLabelText("New password"), {
			target: { value: "new-correct-horse-battery" },
		});
		fireEvent.change(screen.getByLabelText("Confirm password"), {
			target: { value: "new-correct-horse-battery" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Change password" }));

		expect(await screen.findByText("Invalid password")).toBeInTheDocument();
	});

	it("never shows unknown server text", async () => {
		mocks.changePassword.mockRejectedValue(new Error("Something went wrong"));
		render(<ChangePasswordForm />);

		fireEvent.change(screen.getByLabelText("Current password"), {
			target: { value: "old-correct-horse-battery" },
		});
		fireEvent.change(screen.getByLabelText("New password"), {
			target: { value: "new-correct-horse-battery" },
		});
		fireEvent.change(screen.getByLabelText("Confirm password"), {
			target: { value: "new-correct-horse-battery" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Change password" }));

		expect(await screen.findByRole("alert")).not.toHaveTextContent(
			"Something went wrong",
		);
	});
});
