import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoadMore } from "./LoadMore";

/** Observers that report an intersection as soon as they observe, like browsers. */
class VisibleObserver {
	constructor(private readonly callback: IntersectionObserverCallback) {}
	observe() {
		this.callback(
			[{ isIntersecting: true } as IntersectionObserverEntry],
			this as unknown as IntersectionObserver,
		);
	}
	disconnect() {}
}

const base = { status: "24 photos loaded", hasMore: true, isFetching: false };

describe("LoadMore", () => {
	const original = globalThis.IntersectionObserver;

	beforeEach(() => {
		vi.stubGlobal("IntersectionObserver", VisibleObserver);
	});

	afterEach(() => {
		vi.stubGlobal("IntersectionObserver", original);
	});

	it("loads automatically when the sentinel is visible", () => {
		const onLoadMore = vi.fn();
		render(<LoadMore {...base} onLoadMore={onLoadMore} />);

		expect(onLoadMore).toHaveBeenCalledOnce();
	});

	it("does not load while fetching or without further pages", () => {
		const onLoadMore = vi.fn();
		const { rerender } = render(
			<LoadMore {...base} isFetching onLoadMore={onLoadMore} />,
		);
		fireEvent.click(screen.getByRole("button", { name: "Loading..." }));
		rerender(<LoadMore {...base} hasMore={false} onLoadMore={onLoadMore} />);

		expect(onLoadMore).not.toHaveBeenCalled();
		expect(screen.queryByRole("button")).not.toBeInTheDocument();
	});

	it("shows an error and retries only on request", () => {
		const { rerender } = render(
			<LoadMore {...base} isFetching onLoadMore={vi.fn()} />,
		);
		const button = screen.getByRole("button");
		act(() => button.focus());
		const onLoadMore = vi.fn();
		rerender(<LoadMore {...base} isError onLoadMore={onLoadMore} />);
		// A new callback identity must not restart the sentinel either.
		rerender(
			<LoadMore {...base} isError onLoadMore={() => onLoadMore("again")} />,
		);

		expect(screen.getByRole("alert")).toHaveTextContent(
			"Couldn't load your data.",
		);
		expect(onLoadMore).not.toHaveBeenCalled();
		expect(screen.getByRole("button", { name: "Retry" })).toBe(button);
		expect(button).toHaveFocus();

		fireEvent.click(button);
		expect(onLoadMore).toHaveBeenCalledOnce();
	});

	it("moves focus to the status after the last page", () => {
		const { rerender } = render(
			<LoadMore {...base} isFetching onLoadMore={vi.fn()} />,
		);
		act(() => screen.getByRole("button").focus());
		rerender(
			<LoadMore
				status="30 photos loaded"
				hasMore={false}
				isFetching={false}
				onLoadMore={vi.fn()}
			/>,
		);

		expect(screen.getByText("30 photos loaded")).toHaveFocus();
	});
});
