import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { overwriteGetLocale } from "#/paraglide/runtime";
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
		activeProps,
	}: {
		children: React.ReactNode;
		to: string;
		className?: string;
		activeProps?: { className?: string };
	}) => (
		<a
			href={to}
			className={
				mocks.pathname === to && activeProps?.className
					? activeProps.className
					: className
			}
		>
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

	afterEach(() => {
		overwriteGetLocale(() => "en");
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
			screen.queryByRole("link", { name: "History" }),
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
		expect(screen.getByRole("link", { name: "History" })).toHaveAttribute(
			"href",
			"/history",
		);
		expect(screen.getByRole("link", { name: "Photos" })).toHaveAttribute(
			"href",
			"/photos",
		);
	});

	it("highlights the active History link", () => {
		mocks.pathname = "/history";

		render(<Header />);

		expect(screen.getByRole("link", { name: "History" })).toHaveClass(
			"is-active",
		);
		expect(screen.getByRole("link", { name: "Dashboard" })).not.toHaveClass(
			"is-active",
		);
	});

	it("translates the navigation landmark in German", () => {
		overwriteGetLocale(() => "de");

		render(<Header />);

		expect(
			screen.getByRole("navigation", { name: "Hauptnavigation" }),
		).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Verlauf" })).toHaveAttribute(
			"href",
			"/history",
		);
	});
});
