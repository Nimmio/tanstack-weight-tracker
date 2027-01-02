import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { m } from "#/paraglide/messages";
import { RemindersSection } from "./RemindersSection";

vi.mock("#/features/reminders/components/ReminderSettingsCard", () => ({
	ReminderSettingsCard: () => <div>Reminder card</div>,
}));

vi.mock("#/features/summary/components/WeeklySummarySetting", () => ({
	WeeklySummarySetting: ({ initialEnabled }: { initialEnabled: boolean }) => (
		<div>Weekly summary {String(initialEnabled)}</div>
	),
}));

describe("RemindersSection", () => {
	it("renders the reminders heading and both cards", () => {
		render(<RemindersSection emailConfigured weeklySummaryEnabled={false} />);

		expect(
			screen.getByRole("heading", { level: 2, name: "Reminders" }),
		).toBeInTheDocument();
		expect(screen.getByText("Reminder card")).toBeInTheDocument();
		expect(screen.getByText("Weekly summary false")).toBeInTheDocument();
	});

	it("shows one sentence and no controls without a mail server", () => {
		render(
			<RemindersSection emailConfigured={false} weeklySummaryEnabled={false} />,
		);

		expect(screen.getByText(m.email_unavailable())).toBeInTheDocument();
		expect(screen.queryByText(/Reminder card/)).not.toBeInTheDocument();
		expect(screen.queryByText(/Weekly summary/)).not.toBeInTheDocument();
		expect(screen.queryByRole("switch")).not.toBeInTheDocument();
	});
});
