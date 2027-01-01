import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RemindersSection } from "./RemindersSection";

vi.mock("#/features/reminders/components/ReminderSettingsCard", () => ({
	ReminderSettingsCard: ({ emailConfigured }: { emailConfigured: boolean }) => (
		<div>Reminder card {String(emailConfigured)}</div>
	),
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
		expect(screen.getByText("Reminder card true")).toBeInTheDocument();
		expect(screen.getByText("Weekly summary false")).toBeInTheDocument();
	});
});
