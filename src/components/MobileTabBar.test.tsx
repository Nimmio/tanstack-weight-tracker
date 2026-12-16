import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MobileTabBar } from "./MobileTabBar";

const mocks = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("@tanstack/react-router", () => ({
	useRouterState: () => mocks.pathname,
	Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
		<a href={to}>{children}</a>
	),
}));

vi.mock("#/components/AddMenu", () => ({
	AddMenu: () => <button type="button">Add</button>,
}));

describe("MobileTabBar", () => {
	beforeEach(() => {
		mocks.pathname = "/";
	});

	it("shows dashboard, add, and photos actions", () => {
		render(<MobileTabBar />);

		expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute(
			"href",
			"/",
		);
		expect(screen.getByRole("button", { name: "Add" })).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Photos" })).toHaveAttribute(
			"href",
			"/photos",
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
