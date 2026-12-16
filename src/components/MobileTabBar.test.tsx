import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MobileTabBar } from "./MobileTabBar";

const mocks = vi.hoisted(() => ({ pathname: "/" }));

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

vi.mock("#/components/AddMenu", () => ({
	AddMenu: () => <button type="button">Add</button>,
}));

describe("MobileTabBar", () => {
	beforeEach(() => {
		mocks.pathname = "/";
	});

	it("shows dashboard, history, add, and photos actions", () => {
		render(<MobileTabBar />);

		expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute(
			"href",
			"/",
		);
		expect(screen.getByRole("link", { name: "History" })).toHaveAttribute(
			"href",
			"/history",
		);
		expect(screen.getByRole("button", { name: "Add" })).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Photos" })).toHaveAttribute(
			"href",
			"/photos",
		);
	});

	it("highlights the active History tab", () => {
		mocks.pathname = "/history";

		render(<MobileTabBar />);

		expect(screen.getByRole("link", { name: "History" })).toHaveClass(
			"text-foreground",
		);
		expect(screen.getByRole("link", { name: "Dashboard" })).not.toHaveClass(
			"text-foreground",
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
