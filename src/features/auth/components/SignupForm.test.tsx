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
	useRouter: () => ({
		navigate: mocks.navigate,
		invalidate: mocks.invalidate,
	}),
	Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
		<a href={to}>{children}</a>
	),
}));

/**
 * Renders the signup form with a fresh query client.
 *
 * @returns The render result.
 */
function renderSignupForm() {
	const queryClient = new QueryClient();
	return render(
		<QueryClientProvider client={queryClient}>
			<SignupForm />
		</QueryClientProvider>,
	);
}

describe("SignupForm", () => {
	beforeEach(() => {
		mocks.signUp.mockResolvedValue({ error: null });
		mocks.updateSettings.mockResolvedValue({});
	});

	it("validates required fields on submit", async () => {
		renderSignupForm();

		fireEvent.click(screen.getByRole("button", { name: "Create account" }));

		expect(await screen.findByText("Name is required")).toBeInTheDocument();
		expect(screen.getByText("Email is required")).toBeInTheDocument();
		expect(mocks.signUp).not.toHaveBeenCalled();
	});

	it("requires a password with at least twelve characters", async () => {
		renderSignupForm();

		fireEvent.change(screen.getByLabelText("Password"), {
			target: { value: "short" },
		});

		expect(
			await screen.findByText("Use at least 12 characters"),
		).toBeInTheDocument();
	});

	it("creates the account and navigates home", async () => {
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
		fireEvent.click(screen.getByRole("radio", { name: "Pounds" }));
		fireEvent.click(screen.getByRole("button", { name: "Create account" }));

		await waitFor(() => {
			expect(mocks.signUp).toHaveBeenCalledWith({
				name: "Ada",
				email: "ada@example.com",
				password: "correct-horse-battery",
			});
		});
		expect(mocks.updateSettings).toHaveBeenCalledWith({
			data: { weightUnit: "LB" },
		});
		expect(mocks.navigate).toHaveBeenCalledWith({ to: "/" });
	});
});
