import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Header from "./Header";

const mocks = vi.hoisted(() => ({
	pathname: "/",
	session: {
		data: {
			user: { id: "user-1", name: "Test User" },
		},
	} as {
		data: { user: { id: string; name: string } } | null;
	},
}));

vi.mock("@tanstack/react-router", () => ({
	useRouterState: () => mocks.pathname,
	Link: ({
		children,
		to,
		className,
	}: {
		children: React.ReactNode;
		to: string;
		className?: string;
	}) => (
		<a href={to} className={className}>
			{children}
		</a>
	),
}));

vi.mock("#/lib/auth-client", () => ({
	authClient: {
		useSession: () => mocks.session,
	},
}));

vi.mock("#/components/AccountMenu", () => ({
	AccountMenu: () => <div>Account menu</div>,
}));

vi.mock("#/components/AddMenu", () => ({
	AddMenu: () => <button type="button">Add</button>,
}));

describe("Header", () => {
	beforeEach(() => {
		mocks.pathname = "/";
		mocks.session = { data: { user: { id: "user-1", name: "Test User" } } };
	});

	it.each([
		"/login",
		"/signup",
		"/forgot-password",
		"/reset-password",
	])("hides app navigation on the public %s screen", (pathname) => {
		mocks.pathname = pathname;

		render(<Header />);

		expect(
			screen.queryByRole("link", { name: "Dashboard" }),
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole("link", { name: "Photos" }),
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole("link", { name: "Sign in" }),
		).not.toBeInTheDocument();
		expect(screen.queryByText("Account menu")).not.toBeInTheDocument();
	});

	it("shows app navigation when logged in", () => {
		render(<Header />);

		expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute(
			"href",
			"/",
		);
		expect(screen.getByRole("link", { name: "Photos" })).toHaveAttribute(
			"href",
			"/photos",
		);
	});
});
