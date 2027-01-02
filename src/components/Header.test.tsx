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
		activeOptions,
		"aria-label": ariaLabel,
	}: {
		children: React.ReactNode;
		to: string;
		className?: string;
		activeProps?: { className?: string };
		activeOptions?: { exact?: boolean };
		"aria-label"?: string;
	}) => {
		const active = activeOptions?.exact
			? mocks.pathname === to
			: mocks.pathname === to || mocks.pathname.startsWith(`${to}/`);
		return (
			<a
				href={to}
				aria-label={ariaLabel}
				aria-current={active ? "page" : undefined}
				className={
					active && activeProps?.className ? activeProps.className : className
				}
			>
				{children}
			</a>
		);
	},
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

	it.each(["/login", "/signup", "/forgot-password", "/reset-password"])(
		"hides app navigation on the public %s screen",
		(pathname) => {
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
		},
	);

	it("shows a labelled brand that stays recognizable on mobile", () => {
		render(<Header />);

		const brand = screen.getByRole("link", { name: "Weight Tracker" });
		expect(brand).toHaveAttribute("href", "/");
		expect(brand).toHaveTextContent("Weight Tracker");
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

	it("keeps the blur off the header so the fixed add button stays in place", () => {
		render(<Header />);

		const header = screen.getByRole("banner");
		expect(header).not.toHaveClass("backdrop-blur-lg");
		expect(header.firstElementChild).toHaveClass("backdrop-blur-lg");
		expect(header.firstElementChild).toHaveAttribute("aria-hidden", "true");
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
		expect(screen.getByRole("link", { name: "Dashboard" })).not.toHaveAttribute(
			"aria-current",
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
