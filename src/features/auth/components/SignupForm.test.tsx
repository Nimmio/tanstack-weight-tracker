import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SignupForm } from "./SignupForm";

const mocks = vi.hoisted(() => ({
	signUp: vi.fn(),
	updateSettings: vi.fn(),
	navigate: vi.fn(),
	invalidate: vi.fn(),
}));

vi.mock("#/lib/auth-client", () => ({
	authClient: {
		signUp: { email: mocks.signUp },
	},
}));

vi.mock("#/features/settings/server/settings", () => ({
	updateSettings: mocks.updateSettings,
}));

vi.mock("@tanstack/react-router", () => ({
	Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
		<a href={to}>{children}</a>
	),
	useRouter: () => ({
		navigate: mocks.navigate,
		invalidate: mocks.invalidate,
	}),
}));

/**
 * Renders the signup form with a fresh query client.
 *
 * @param emailVerificationRequired - Whether verification is required.
 * @returns The render result.
 */
function renderSignupForm(emailVerificationRequired = true) {
	const queryClient = new QueryClient();
	return render(
		<QueryClientProvider client={queryClient}>
			<SignupForm emailVerificationRequired={emailVerificationRequired} />
		</QueryClientProvider>,
	);
}

describe("SignupForm", () => {
	beforeEach(() => {
		window.localStorage.clear();
		mocks.signUp.mockReset();
		mocks.signUp.mockResolvedValue({ error: null });
		mocks.updateSettings.mockReset();
		mocks.updateSettings.mockResolvedValue({});
		mocks.navigate.mockReset();
		mocks.invalidate.mockReset();
	});

	it("validates required fields on submit", async () => {
		renderSignupForm();

		fireEvent.click(screen.getByRole("button", { name: "Create account" }));

		expect(await screen.findByText("Name is required")).toBeInTheDocument();
		expect(screen.getByText("Email is required")).toBeInTheDocument();
		expect(mocks.signUp).not.toHaveBeenCalled();
	});

	it("requires a password with at least eight characters on blur", async () => {
		renderSignupForm();

		const password = screen.getByLabelText("Password");
		fireEvent.change(password, { target: { value: "short" } });
		expect(
			screen.queryByText("Use at least 8 characters"),
		).not.toBeInTheDocument();

		fireEvent.blur(password);
		expect(
			await screen.findByText("Use at least 8 characters"),
		).toBeInTheDocument();
	});

	it("requires the password to be repeated", async () => {
		renderSignupForm();

		fireEvent.change(screen.getByLabelText("Name"), {
			target: { value: "Ada" },
		});
		fireEvent.change(screen.getByLabelText("Email"), {
			target: { value: "ada@example.com" },
		});
		fireEvent.change(screen.getByLabelText("Password"), {
			target: { value: "secret12" },
		});
		fireEvent.change(screen.getByLabelText("Confirm password"), {
			target: { value: "secret34" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Create account" }));

		expect(
			await screen.findByText("Passwords do not match"),
		).toBeInTheDocument();
		expect(mocks.signUp).not.toHaveBeenCalled();
	});

	it("requires the confirmation field", async () => {
		renderSignupForm();

		fireEvent.change(screen.getByLabelText("Name"), {
			target: { value: "Ada" },
		});
		fireEvent.change(screen.getByLabelText("Email"), {
			target: { value: "ada@example.com" },
		});
		fireEvent.change(screen.getByLabelText("Password"), {
			target: { value: "secret12" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Create account" }));

		expect(
			await screen.findByText("Confirm your password"),
		).toBeInTheDocument();
		expect(mocks.signUp).not.toHaveBeenCalled();
	});

	it("creates the account and asks the user to verify their email", async () => {
		renderSignupForm();

		fireEvent.change(screen.getByLabelText("Name"), {
			target: { value: "Ada" },
		});
		fireEvent.change(screen.getByLabelText("Email"), {
			target: { value: "ada@example.com" },
		});
		fireEvent.change(screen.getByLabelText("Password"), {
			target: { value: "correct-horse-battery" },
		});
		fireEvent.change(screen.getByLabelText("Confirm password"), {
			target: { value: "correct-horse-battery" },
		});
		fireEvent.click(screen.getByRole("radio", { name: "Pounds" }));
		fireEvent.click(screen.getByRole("button", { name: "Create account" }));

		await waitFor(() => {
			expect(mocks.signUp).toHaveBeenCalledWith({
				name: "Ada",
				email: "ada@example.com",
				password: "correct-horse-battery",
			});
		});
		expect(
			await screen.findByRole("heading", {
				level: 1,
				name: "Check your email",
			}),
		).toBeInTheDocument();
		expect(
			screen.getByText(/We sent a verification link to ada@example.com/),
		).toBeInTheDocument();
		expect(window.localStorage.getItem("weight-tracker.pending-unit")).toBe(
			"LB",
		);
	});

	it("maps sign-up error codes to localized messages without raw server text", async () => {
		mocks.signUp.mockResolvedValue({
			error: {
				code: "USER_ALREADY_EXISTS",
				message: "User already exists. Use another email.",
			},
		});
		renderSignupForm();

		fireEvent.change(screen.getByLabelText("Name"), {
			target: { value: "Ada" },
		});
		fireEvent.change(screen.getByLabelText("Email"), {
			target: { value: "ada@example.com" },
		});
		fireEvent.change(screen.getByLabelText("Password"), {
			target: { value: "secret12" },
		});
		fireEvent.change(screen.getByLabelText("Confirm password"), {
			target: { value: "secret12" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Create account" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"That email is already in use.",
		);
		expect(
			screen.queryByText(/User already exists\. Use another email\./),
		).not.toBeInTheDocument();
	});

	it("shows a localized network error when sign-up throws", async () => {
		mocks.signUp.mockRejectedValue(new TypeError("Failed to fetch"));
		renderSignupForm();

		fireEvent.change(screen.getByLabelText("Name"), {
			target: { value: "Ada" },
		});
		fireEvent.change(screen.getByLabelText("Email"), {
			target: { value: "ada@example.com" },
		});
		fireEvent.change(screen.getByLabelText("Password"), {
			target: { value: "secret12" },
		});
		fireEvent.change(screen.getByLabelText("Confirm password"), {
			target: { value: "secret12" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Create account" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Couldn't reach the server. Check your connection and try again.",
		);
	});

	it("signs in immediately when email verification is not required", async () => {
		renderSignupForm(false);

		fireEvent.change(screen.getByLabelText("Name"), {
			target: { value: "Ada" },
		});
		fireEvent.change(screen.getByLabelText("Email"), {
			target: { value: "ada@example.com" },
		});
		fireEvent.change(screen.getByLabelText("Password"), {
			target: { value: "secret12" },
		});
		fireEvent.change(screen.getByLabelText("Confirm password"), {
			target: { value: "secret12" },
		});
		fireEvent.click(screen.getByRole("radio", { name: "Pounds" }));
		fireEvent.click(screen.getByRole("button", { name: "Create account" }));

		await waitFor(() => {
			expect(mocks.updateSettings).toHaveBeenCalledWith({
				data: { weightUnit: "LB" },
			});
		});
		await waitFor(() => {
			expect(mocks.navigate).toHaveBeenCalledWith({ to: "/" });
		});
		expect(
			screen.queryByRole("heading", { name: "Check your email" }),
		).not.toBeInTheDocument();
	});
});
