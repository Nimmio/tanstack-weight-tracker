import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { overwriteGetLocale } from "#/paraglide/runtime";
import { MobileTabBar } from "./MobileTabBar";

const mocks = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("@tanstack/react-router", () => ({
	useRouterState: () => mocks.pathname,
	Link: ({
		children,
		to,
		className,
		activeProps,
		activeOptions,
	}: {
		children: React.ReactNode;
		to: string;
		className?: string;
		activeProps?: { className?: string };
		activeOptions?: { exact?: boolean };
	}) => {
		const active = activeOptions?.exact
			? mocks.pathname === to
			: mocks.pathname === to || mocks.pathname.startsWith(`${to}/`);
		return (
			<a
				href={to}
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

describe("MobileTabBar", () => {
	beforeEach(() => {
		mocks.pathname = "/";
	});

	afterEach(() => {
		overwriteGetLocale(() => "en");
	});

	it("shows four tabs around an empty middle slot for the add FAB", () => {
		const { container } = render(<MobileTabBar />);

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
		expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute(
			"href",
			"/settings",
		);
		expect(
			screen.queryByRole("button", { name: "Add" }),
		).not.toBeInTheDocument();
		const grid = container.querySelector("nav > div");
		expect(grid).toHaveClass("grid-cols-5");
		expect(grid?.children).toHaveLength(5);
		expect(grid?.children[2]).toHaveAttribute("aria-hidden", "true");
		expect(screen.getByRole("link", { name: "Dashboard" })).toHaveClass(
			"min-h-12",
		);
	});

	it("highlights the active History tab with aria-current", () => {
		mocks.pathname = "/history";

		render(<MobileTabBar />);

		expect(screen.getByRole("link", { name: "History" })).toHaveClass(
			"text-primary",
		);
		expect(screen.getByRole("link", { name: "History" })).toHaveAttribute(
			"aria-current",
			"page",
		);
		expect(screen.getByRole("link", { name: "Dashboard" })).not.toHaveClass(
			"text-primary",
		);
	});

	it("uses exact matching for the dashboard tab", () => {
		mocks.pathname = "/history";

		render(<MobileTabBar />);

		expect(screen.getByRole("link", { name: "Dashboard" })).not.toHaveAttribute(
			"aria-current",
		);
	});

	it("translates the navigation landmark and labels in German", () => {
		overwriteGetLocale(() => "de");

		render(<MobileTabBar />);

		expect(
			screen.getByRole("navigation", { name: "Hauptnavigation" }),
		).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Verlauf" })).toHaveAttribute(
			"href",
			"/history",
		);
	});

	it.each([
		"/login",
		"/signup",
		"/forgot-password",
		"/reset-password",
	])("stays hidden on the public %s screen", (pathname) => {
		mocks.pathname = pathname;

		const { container } = render(<MobileTabBar />);

		expect(container).toBeEmptyDOMElement();
	});
});
