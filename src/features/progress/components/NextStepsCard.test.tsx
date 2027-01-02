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
		render(<NextStepsCard entryCount={1} hasGoal={false} />);

		expect(screen.getByText("Next steps")).toBeInTheDocument();
		expect(screen.queryByText(/goal/i)).not.toBeInTheDocument();
		expect(
			screen.getByRole("link", { name: /Add your height/ }),
		).toHaveAttribute("href", "/settings#appearance");
		expect(
			screen.getByRole("link", { name: /Set up email reminders/ }),
		).toHaveAttribute("href", "/settings#reminders");
	});

	it("leaves out steps that are not available", () => {
		render(
			<NextStepsCard entryCount={1} hasGoal={false} showHeightStep={false} />,
		);

		expect(screen.getAllByRole("link")).toHaveLength(1);
		expect(
			screen.getByRole("link", { name: /Set up email reminders/ }),
		).toBeInTheDocument();
	});

	it("hides when no step is left", () => {
		const { container } = render(
			<NextStepsCard
				entryCount={1}
				hasGoal={false}
				showHeightStep={false}
				showReminderStep={false}
			/>,
		);

		expect(container).toBeEmptyDOMElement();
	});

	it("hides when a goal exists or after more than three entries", () => {
		const { container, rerender } = render(
			<NextStepsCard entryCount={1} hasGoal />,
		);
		expect(container).toBeEmptyDOMElement();

		rerender(<NextStepsCard entryCount={4} hasGoal={false} />);
		expect(container).toBeEmptyDOMElement();
	});

	it("dismisses and stays hidden from localStorage", () => {
		const { container, unmount } = render(
			<NextStepsCard entryCount={1} hasGoal={false} />,
		);

		fireEvent.click(screen.getByRole("button", { name: "Hide next steps" }));
		expect(container).toBeEmptyDOMElement();
		expect(
			window.localStorage.getItem("weight-tracker.next-steps.dismissed"),
		).toBe("1");

		unmount();
		const { container: remounted } = render(
			<NextStepsCard entryCount={1} hasGoal={false} />,
		);
		expect(remounted).toBeEmptyDOMElement();
	});
});
