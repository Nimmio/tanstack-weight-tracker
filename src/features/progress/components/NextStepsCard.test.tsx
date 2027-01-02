import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextStepsCard } from "./NextStepsCard";

vi.mock("@tanstack/react-router", () => ({
	Link: ({
		children,
		to,
		hash,
		...rest
	}: {
		children: React.ReactNode;
		to: string;
		hash?: string;
	} & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
		<a href={`${to}${hash ? `#${hash}` : ""}`} {...rest}>
			{children}
		</a>
	),
}));

describe("NextStepsCard", () => {
	beforeEach(() => {
		window.localStorage.clear();
	});

	it("shows after the first entry while no goal exists", () => {
		render(
			<NextStepsCard entryCount={1} hasGoal={false} onOpenGoal={vi.fn()} />,
		);

		expect(screen.getByText("Next steps")).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Set goal" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("link", { name: /Add your height/ }),
		).toHaveAttribute("href", "/settings#appearance");
		expect(
			screen.getByRole("link", { name: /Set up email reminders/ }),
		).toHaveAttribute("href", "/settings#reminders");
	});

	it("leaves out steps that are not available", () => {
		render(
			<NextStepsCard
				entryCount={1}
				hasGoal={false}
				showHeightStep={false}
				showReminderStep={false}
				onOpenGoal={vi.fn()}
			/>,
		);

		expect(
			screen.getByRole("button", { name: "Set goal" }),
		).toBeInTheDocument();
		expect(screen.queryByRole("link")).not.toBeInTheDocument();
	});

	it("opens the goal dialog", () => {
		const onOpenGoal = vi.fn();
		render(
			<NextStepsCard entryCount={2} hasGoal={false} onOpenGoal={onOpenGoal} />,
		);

		fireEvent.click(screen.getByRole("button", { name: "Set goal" }));
		expect(onOpenGoal).toHaveBeenCalledOnce();
	});

	it("hides when a goal exists or after more than three entries", () => {
		const { container, rerender } = render(
			<NextStepsCard entryCount={1} hasGoal onOpenGoal={vi.fn()} />,
		);
		expect(container).toBeEmptyDOMElement();

		rerender(
			<NextStepsCard entryCount={4} hasGoal={false} onOpenGoal={vi.fn()} />,
		);
		expect(container).toBeEmptyDOMElement();
	});

	it("dismisses and stays hidden from localStorage", () => {
		const { container, unmount } = render(
			<NextStepsCard entryCount={1} hasGoal={false} onOpenGoal={vi.fn()} />,
		);

		fireEvent.click(screen.getByRole("button", { name: "Hide next steps" }));
		expect(container).toBeEmptyDOMElement();
		expect(
			window.localStorage.getItem("weight-tracker.next-steps.dismissed"),
		).toBe("1");

		unmount();
		const { container: remounted } = render(
			<NextStepsCard entryCount={1} hasGoal={false} onOpenGoal={vi.fn()} />,
		);
		expect(remounted).toBeEmptyDOMElement();
	});
});
