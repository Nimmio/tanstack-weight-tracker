import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { overwriteGetLocale } from "#/paraglide/runtime";
import { LoginForm } from "./LoginForm";

const mocks = vi.hoisted(() => ({
	signIn: vi.fn(),
	updateSettings: vi.fn(),
	navigate: vi.fn(),
	invalidate: vi.fn(),
}));

vi.mock("#/lib/auth-client", () => ({
	authClient: {
		signIn: { email: mocks.signIn },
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
 * Renders the login form with a fresh query client.
 *
 * @returns The render result and the query client.
 */
function renderLoginForm() {
	const queryClient = new QueryClient();
	const result = render(
		<QueryClientProvider client={queryClient}>
			<LoginForm />
		</QueryClientProvider>,
	);
	return { ...result, queryClient };
}

describe("LoginForm", () => {
	beforeEach(() => {
		window.localStorage.clear();
		mocks.signIn.mockResolvedValue({ error: null });
		mocks.updateSettings.mockResolvedValue({});
	});

	afterEach(() => {
		overwriteGetLocale(() => "en");
	});

	it("shows validation errors for an empty submit", async () => {
		renderLoginForm();

		fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

		expect(await screen.findByText("Email is required")).toBeInTheDocument();
		expect(screen.getByText("Password is required")).toBeInTheDocument();
		expect(mocks.signIn).not.toHaveBeenCalled();
	});

	it("signs in, applies the pending unit, clears the cache, and navigates home", async () => {
		window.localStorage.setItem("weight-tracker.pending-unit", "LB");
		const clearSpy = vi.spyOn(QueryClient.prototype, "clear");
		renderLoginForm();

		fireEvent.change(screen.getByLabelText("Email"), {
			target: { value: "a@example.com" },
		});
		fireEvent.change(screen.getByLabelText("Password"), {
			target: { value: "password123" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

		await waitFor(() => {
			expect(mocks.signIn).toHaveBeenCalledWith({
				email: "a@example.com",
				password: "password123",
			});
		});
		expect(mocks.updateSettings).toHaveBeenCalledWith({
			data: { weightUnit: "LB" },
		});
		expect(clearSpy).toHaveBeenCalled();
		expect(mocks.invalidate).toHaveBeenCalled();
		expect(mocks.navigate).toHaveBeenCalledWith({ to: "/" });
	});

	it("maps better-auth error codes to localized messages without navigating", async () => {
		mocks.signIn.mockResolvedValue({
			error: {
				code: "INVALID_EMAIL_OR_PASSWORD",
				message: "Invalid email or password",
			},
		});
		renderLoginForm();

		fireEvent.change(screen.getByLabelText("Email"), {
			target: { value: "a@example.com" },
		});
		fireEvent.change(screen.getByLabelText("Password"), {
			target: { value: "password123" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Invalid email or password",
		);
		expect(mocks.navigate).not.toHaveBeenCalled();
	});

	it("shows a localized network error when the request throws", async () => {
		mocks.signIn.mockRejectedValue(new TypeError("Failed to fetch"));
		renderLoginForm();

		fireEvent.change(screen.getByLabelText("Email"), {
			target: { value: "a@example.com" },
		});
		fireEvent.change(screen.getByLabelText("Password"), {
			target: { value: "password123" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Couldn't reach the server. Check your connection and try again.",
		);
		expect(mocks.navigate).not.toHaveBeenCalled();
	});

	it("does not show an email error while typing, only on blur", async () => {
		renderLoginForm();

		const email = screen.getByLabelText("Email");
		fireEvent.change(email, { target: { value: "not-an-email" } });
		expect(screen.queryByText("Enter a valid email")).not.toBeInTheDocument();
		fireEvent.blur(email);
		expect(await screen.findByText("Enter a valid email")).toBeInTheDocument();
	});

	it("does not show a password error while typing, only on blur", async () => {
		renderLoginForm();

		const password = screen.getByLabelText("Password");
		fireEvent.change(password, { target: { value: "x" } });
		fireEvent.change(password, { target: { value: "" } });
		expect(screen.queryByText("Password is required")).not.toBeInTheDocument();
		fireEvent.blur(password);
		expect(await screen.findByText("Password is required")).toBeInTheDocument();
	});

	it("uses a translated fallback error when the server gives no message", async () => {
		overwriteGetLocale(() => "de");
		mocks.signIn.mockResolvedValue({ error: {} });
		renderLoginForm();

		fireEvent.change(screen.getByLabelText("E-Mail"), {
			target: { value: "a@example.com" },
		});
		fireEvent.change(screen.getByLabelText("Passwort"), {
			target: { value: "password123" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Anmelden" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Anmeldung nicht möglich",
		);
	});
});
