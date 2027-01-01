import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ReminderSettingsCard } from "./ReminderSettingsCard";

const mocks = vi.hoisted(() => ({
	reminder: {
		isLoading: false,
		isError: false,
		data: {
			id: "reminder-1",
			userId: "user-a",
			enabled: true,
			timeOfDay: "08:30",
			weekdays: [1, 3, 5],
			timezone: "Europe/Berlin",
			channel: "EMAIL" as const,
			lastSentOn: null,
		},
	},
	save: vi.fn(),
	refetch: vi.fn(),
	toastSuccess: vi.fn(),
	toastError: vi.fn(),
}));

vi.mock("../queries", () => ({
	useReminder: () => mocks.reminder,
	useSaveReminder: () => ({
		mutateAsync: mocks.save,
		isPending: false,
	}),
}));

vi.mock("sonner", () => ({
	toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

describe("ReminderSettingsCard", () => {
	beforeEach(() => {
		mocks.reminder = {
			isLoading: false,
			isError: false,
			data: {
				id: "reminder-1",
				userId: "user-a",
				enabled: true,
				timeOfDay: "08:30",
				weekdays: [1, 3, 5],
				timezone: "Europe/Berlin",
				channel: "EMAIL" as const,
				lastSentOn: null,
			},
		};
		mocks.save.mockReset();
		mocks.save.mockResolvedValue({});
		mocks.toastSuccess.mockReset();
		mocks.toastError.mockReset();
	});

	it("loads saved settings and turns reminders off with one switch", async () => {
		render(<ReminderSettingsCard emailConfigured />);

		const toggle = screen.getByRole("switch", { name: "Email reminders" });
		expect(toggle).toBeChecked();
		expect(screen.getByLabelText("Reminder time")).toHaveValue("08:30");

		fireEvent.click(toggle);
		expect(toggle).not.toBeChecked();
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(mocks.save).toHaveBeenCalledWith({
				enabled: false,
				timeOfDay: "08:30",
				weekdays: [1, 3, 5],
				timezone,
				channel: "EMAIL",
			});
		});
		expect(mocks.toastSuccess).toHaveBeenCalledWith("Saved");
	});

	it("saves a changed time and weekday selection", async () => {
		render(<ReminderSettingsCard emailConfigured />);

		fireEvent.change(screen.getByLabelText("Reminder time"), {
			target: { value: "07:15" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Tuesday" }));
		fireEvent.click(screen.getByRole("button", { name: "Friday" }));
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(mocks.save).toHaveBeenCalledWith({
				enabled: true,
				timeOfDay: "07:15",
				weekdays: [1, 2, 3],
				timezone,
				channel: "EMAIL",
			});
		});
	});

	it("explains when email is not configured and disables the controls", () => {
		render(<ReminderSettingsCard emailConfigured={false} />);

		expect(
			screen.getByText(/Email is not configured on this server/),
		).toBeInTheDocument();
		expect(
			screen.getByRole("switch", { name: "Email reminders" }),
		).toBeDisabled();
		expect(screen.getByLabelText("Reminder time")).toBeDisabled();
		expect(screen.getByRole("button", { name: "Monday" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
	});

	it("tells users that reminder changes are applied on save", () => {
		render(<ReminderSettingsCard emailConfigured />);

		expect(
			screen.getByText("Changes are applied when you save."),
		).toBeInTheDocument();
	});

	it("keeps time and weekdays editable while reminders are off", async () => {
		mocks.reminder.data.enabled = false;
		render(<ReminderSettingsCard emailConfigured />);

		const time = screen.getByLabelText("Reminder time");
		expect(time).toBeEnabled();
		fireEvent.change(time, { target: { value: "06:45" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(mocks.save).toHaveBeenCalledWith({
				enabled: false,
				timeOfDay: "06:45",
				weekdays: [1, 3, 5],
				timezone,
				channel: "EMAIL",
			});
		});
	});

	it("validates the reminder time before saving", async () => {
		render(<ReminderSettingsCard emailConfigured />);

		fireEvent.change(screen.getByLabelText("Reminder time"), {
			target: { value: "" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		expect(
			await screen.findByText("Enter a time in HH:mm format"),
		).toBeInTheDocument();
		expect(mocks.save).not.toHaveBeenCalled();
	});

	it("explains why the last weekday cannot be deselected", () => {
		mocks.reminder.data.weekdays = [1];
		render(<ReminderSettingsCard emailConfigured />);

		expect(
			screen.getByText("At least one day must remain selected."),
		).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Monday" }));
		expect(screen.getByRole("button", { name: "Monday" })).toHaveAttribute(
			"data-state",
			"on",
		);
		expect(
			screen.getByText("At least one day must remain selected."),
		).toBeInTheDocument();
	});

	it("shows an error toast when saving fails", async () => {
		mocks.save.mockRejectedValue(new Error("network"));
		render(<ReminderSettingsCard emailConfigured />);

		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => {
			expect(mocks.toastError).toHaveBeenCalledWith("Unable to save");
		});
	});
});
