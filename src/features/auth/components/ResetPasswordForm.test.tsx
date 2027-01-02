import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ResetPasswordForm } from "./ResetPasswordForm";

const mocks = vi.hoisted(() => ({
	resetPassword: vi.fn(),
}));

vi.mock("#/lib/auth-client", () => ({
	authClient: {
		resetPassword: mocks.resetPassword,
	},
}));

vi.mock("@tanstack/react-router", () => ({
	Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
		<a href={to}>{children}</a>
	),
}));

/**
 * Fills both password fields.
 *
 * @param password - The new password.
 * @param confirmation - The confirmation value.
 */
function fillPasswords(password: string, confirmation = password) {
	fireEvent.change(screen.getByLabelText("New password"), {
		target: { value: password },
	});
	fireEvent.change(screen.getByLabelText("Confirm password"), {
		target: { value: confirmation },
	});
}

describe("ResetPasswordForm", () => {
	beforeEach(() => {
		mocks.resetPassword.mockReset();
		mocks.resetPassword.mockResolvedValue({ error: null });
	});

	it("rejects a password that is too short", async () => {
		render(<ResetPasswordForm token="token" />);

		fillPasswords("short");
		fireEvent.click(screen.getByRole("button", { name: "Reset password" }));

		expect(
			await screen.findByText("Use at least 8 characters"),
		).toBeInTheDocument();
		expect(mocks.resetPassword).not.toHaveBeenCalled();
	});

	it("requires matching passwords", async () => {
		render(<ResetPasswordForm token="token" />);

		fillPasswords("correct-horse-battery", "different-password");
		fireEvent.click(screen.getByRole("button", { name: "Reset password" }));

		expect(
			await screen.findByText("Passwords do not match"),
		).toBeInTheDocument();
		expect(mocks.resetPassword).not.toHaveBeenCalled();
	});

	it("resets the password and shows the success state", async () => {
		render(<ResetPasswordForm token="token" />);

		fillPasswords("correct-horse-battery");
		fireEvent.click(screen.getByRole("button", { name: "Reset password" }));

		await waitFor(() => {
			expect(mocks.resetPassword).toHaveBeenCalledWith({
				newPassword: "correct-horse-battery",
				token: "token",
			});
		});
		expect(
			screen.getByText("Your password was reset. You can sign in now."),
		).toBeInTheDocument();
	});

	it("shows a notice and forgot-password link without a token", () => {
		render(<ResetPasswordForm token={undefined} />);

		expect(
			screen.getByText("The reset link is invalid or has expired."),
		).toBeInTheDocument();
		expect(
			screen.getByRole("link", { name: "Request a new reset link" }),
		).toHaveAttribute("href", "/forgot-password");
		expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
		expect(mocks.resetPassword).not.toHaveBeenCalled();
	});

	it("offers a new reset link when the token is rejected", async () => {
		mocks.resetPassword.mockResolvedValue({
			error: { code: "INVALID_TOKEN", message: "Invalid token" },
		});
		render(<ResetPasswordForm token="expired-token" />);

		fillPasswords("correct-horse-battery");
		fireEvent.click(screen.getByRole("button", { name: "Reset password" }));

		expect(
			await screen.findByText("The reset link is invalid or has expired."),
		).toBeInTheDocument();
		expect(
			screen.getByRole("link", { name: "Request a new reset link" }),
		).toHaveAttribute("href", "/forgot-password");
	});

	it("keeps the link usable after a leaked password", async () => {
		mocks.resetPassword.mockResolvedValue({
			error: { code: "PASSWORD_COMPROMISED", status: 400 },
		});
		render(<ResetPasswordForm token="token" />);

		fillPasswords("correct-horse-battery");
		fireEvent.click(screen.getByRole("button", { name: "Reset password" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(/compromised/i);
		expect(screen.getByLabelText("New password")).toBeInTheDocument();
	});

	it("does not blame the link for other errors", async () => {
		mocks.resetPassword.mockResolvedValue({ error: { status: 429 } });
		render(<ResetPasswordForm token="token" />);

		fillPasswords("correct-horse-battery");
		fireEvent.click(screen.getByRole("button", { name: "Reset password" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Too many attempts. Please try again later.",
		);
	});
});
