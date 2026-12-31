import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ForgotPasswordForm } from "./ForgotPasswordForm";

const mocks = vi.hoisted(() => ({
	requestPasswordReset: vi.fn(),
}));

vi.mock("#/lib/auth-client", () => ({
	authClient: {
		requestPasswordReset: mocks.requestPasswordReset,
	},
}));

vi.mock("@tanstack/react-router", () => ({
	Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
		<a href={to}>{children}</a>
	),
}));

describe("ForgotPasswordForm", () => {
	beforeEach(() => {
		mocks.requestPasswordReset.mockReset();
		mocks.requestPasswordReset.mockResolvedValue({ error: null });
	});

	it("validates the email address", async () => {
		render(<ForgotPasswordForm emailEnabled />);

		fireEvent.change(screen.getByLabelText("Email"), {
			target: { value: "not-an-email" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));

		expect(await screen.findByText("Enter a valid email")).toBeInTheDocument();
		expect(mocks.requestPasswordReset).not.toHaveBeenCalled();
	});

	it("shows the same confirmation after sending", async () => {
		render(<ForgotPasswordForm emailEnabled />);

		fireEvent.change(screen.getByLabelText("Email"), {
			target: { value: "ada@example.com" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));

		await waitFor(() => {
			expect(mocks.requestPasswordReset).toHaveBeenCalledWith({
				email: "ada@example.com",
				redirectTo: `${window.location.origin}/reset-password`,
			});
		});
		expect(
			screen.getByText("If that email exists, we sent a reset link."),
		).toBeInTheDocument();
		expect(
			screen.queryByText(/Email is not set up on this server/),
		).not.toBeInTheDocument();
	});

	it("shows a real error on network failure instead of the confirmation", async () => {
		mocks.requestPasswordReset.mockRejectedValue(new Error("network"));
		render(<ForgotPasswordForm emailEnabled />);

		fireEvent.change(screen.getByLabelText("Email"), {
			target: { value: "ada@example.com" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Couldn't reach the server. Check your connection and try again.",
		);
		expect(
			screen.queryByText("If that email exists, we sent a reset link."),
		).not.toBeInTheDocument();
	});

	it("shows a real error on rate limiting instead of the confirmation", async () => {
		mocks.requestPasswordReset.mockResolvedValue({
			error: { status: 429 },
		});
		render(<ForgotPasswordForm emailEnabled />);

		fireEvent.change(screen.getByLabelText("Email"), {
			target: { value: "ada@example.com" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Too many attempts. Please try again later.",
		);
		expect(
			screen.queryByText("If that email exists, we sent a reset link."),
		).not.toBeInTheDocument();
	});

	it("lets the user send the email again from the confirmation", async () => {
		render(<ForgotPasswordForm emailEnabled />);

		fireEvent.change(screen.getByLabelText("Email"), {
			target: { value: "ada@example.com" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
		await screen.findByText("If that email exists, we sent a reset link.");

		fireEvent.click(screen.getByRole("button", { name: "Send again" }));

		await waitFor(() => {
			expect(mocks.requestPasswordReset).toHaveBeenCalledTimes(2);
		});
	});

	it("explains admin recovery when email is not configured", () => {
		render(<ForgotPasswordForm emailEnabled={false} />);

		expect(
			screen.getByText(
				"Email is not set up on this server. Ask the administrator to run npm run user:reset-link.",
			),
		).toBeInTheDocument();
		expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "Send reset link" }),
		).not.toBeInTheDocument();
		expect(
			screen.queryByText("If that email exists, we sent a reset link."),
		).not.toBeInTheDocument();
		expect(
			screen.getByRole("link", { name: "Back to sign in" }),
		).toHaveAttribute("href", "/login");
	});
});
