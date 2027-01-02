import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// Many tests replace `sonner` without `getToasts`, which every dialog would call
// on opening. The component's own test unmocks it.
vi.mock("#/components/ui/dismiss-success-toasts", () => ({
	DismissSuccessToasts: () => null,
}));

// The default environment is jsdom. Integration tests that opt into the Node
// environment (`// @vitest-environment node`) skip the browser-only setup.
if (typeof window !== "undefined") {
	// The 1 s default is too short for role queries on large jsdom trees when CI
	// runners are busy; passing tests are not slowed down by a higher ceiling.
	configure({ asyncUtilTimeout: 5000 });

	afterEach(() => {
		cleanup();
	});

	// jsdom does not implement the browser APIs used by Radix and Recharts.
	Object.defineProperty(window, "matchMedia", {
		writable: true,
		value: vi.fn().mockImplementation((query: string) => ({
			matches: false,
			media: query,
			onchange: null,
			addListener: vi.fn(),
			removeListener: vi.fn(),
			addEventListener: vi.fn(),
			removeEventListener: vi.fn(),
			dispatchEvent: vi.fn(),
		})),
	});

	class ResizeObserverMock {
		observe = vi.fn();
		unobserve = vi.fn();
		disconnect = vi.fn();
	}

	class IntersectionObserverMock {
		observe = vi.fn();
		unobserve = vi.fn();
		disconnect = vi.fn();
		takeRecords = vi.fn(() => []);
	}

	vi.stubGlobal("ResizeObserver", ResizeObserverMock);
	vi.stubGlobal("IntersectionObserver", IntersectionObserverMock);

	if (!URL.createObjectURL) {
		URL.createObjectURL = vi.fn(() => "blob:preview");
	}

	if (!URL.revokeObjectURL) {
		URL.revokeObjectURL = vi.fn();
	}

	if (!Element.prototype.scrollIntoView) {
		Element.prototype.scrollIntoView = vi.fn();
	}

	if (!Element.prototype.hasPointerCapture) {
		Element.prototype.hasPointerCapture = vi.fn(() => false);
	}

	if (!Element.prototype.releasePointerCapture) {
		Element.prototype.releasePointerCapture = vi.fn();
	}
}
