import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AccountMenu } from "./AccountMenu";

const mocks = vi.hoisted(() => ({
	signOut: vi.fn(),
	updateUnit: vi.fn(),
	updateLocale: vi.fn(),
	setLocale: vi.fn(),
}));

vi.mock("#/paraglide/runtime", async (importOriginal) => {
	const actual = await importOriginal<typeof import("#/paraglide/runtime")>();
	return {
		...actual,
		getLocale: () => "en",
		setLocale: mocks.setLocale,
	};
});

vi.mock("@tanstack/react-router", () => ({
	Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
		<a href={to}>{children}</a>
	),
}));

vi.mock("#/lib/auth-client", () => ({
	authClient: {
		useSession: () => ({
			data: { user: { name: "Ada", email: "ada@example.com" } },
			isPending: false,
		}),
	},
}));

vi.mock("#/features/auth/hooks/useSignOut", () => ({
	useSignOut: () => mocks.signOut,
}));

vi.mock("#/features/settings/queries", () => ({
	useWeightUnit: () => "KG",
	useUpdateWeightUnit: () => ({
		mutate: mocks.updateUnit,
		isPending: false,
	}),
	useUpdateLocale: () => ({
		mutate: mocks.updateLocale,
	}),
}));

describe("AccountMenu", () => {
	it("opens the account menu with the user's details and preferences", async () => {
		const user = userEvent.setup();
		render(<AccountMenu />);

		await user.click(screen.getByRole("button", { name: "Account menu" }));

		expect(await screen.findByText("Ada")).toBeInTheDocument();
		expect(screen.getByText("ada@example.com")).toBeInTheDocument();
		expect(screen.getByText("Units")).toBeInTheDocument();
		expect(screen.getByText("Kilograms")).toBeInTheDocument();
		expect(screen.getByText("Language")).toBeInTheDocument();
		expect(screen.getByText("Theme")).toBeInTheDocument();
		expect(screen.getByText("Sign out")).toBeInTheDocument();
	});

	it("updates the weight unit from the menu", async () => {
		const user = userEvent.setup();
		render(<AccountMenu />);

		await user.click(screen.getByRole("button", { name: "Account menu" }));
		await user.click(
			await screen.findByRole("menuitemradio", { name: "Pounds" }),
		);

		expect(mocks.updateUnit).toHaveBeenCalledWith({ weightUnit: "LB" });
	});

	it("persists the language selected from the menu", async () => {
		const user = userEvent.setup();
		render(<AccountMenu />);

		await user.click(screen.getByRole("button", { name: "Account menu" }));
		await user.click(
			await screen.findByRole("menuitemradio", { name: "Deutsch" }),
		);

		expect(mocks.setLocale).toHaveBeenCalledWith("de");
		expect(mocks.updateLocale).toHaveBeenCalledWith({ locale: "de" });
		// Switching reloads the page, so the save has to start first.
		expect(mocks.updateLocale.mock.invocationCallOrder[0]).toBeLessThan(
			mocks.setLocale.mock.invocationCallOrder[0],
		);
	});
});
