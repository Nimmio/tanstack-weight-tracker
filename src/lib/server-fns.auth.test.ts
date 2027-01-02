// @vitest-environment node
import { runWithStartContext } from "@tanstack/start-storage-context";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	requireUser: vi.fn(async () => {
		const error = Object.assign(new Error("Unauthorized"), {
			name: "AppError",
			code: "UNAUTHORIZED",
		});
		throw error;
	}),
	env: {
		NODE_ENV: "test",
		BETTER_AUTH_URL: "http://localhost:3000",
		BETTER_AUTH_SECRET: "test-secret-that-is-long-enough-for-better-auth",
		S3_ENDPOINT: "http://localhost:3900",
		S3_INTERNAL_ENDPOINT: undefined,
		S3_REGION: "garage",
		S3_BUCKET: "weight-tracker-photos",
		S3_ACCESS_KEY: "test-access-key",
		S3_SECRET_KEY: "test-secret-key",
		S3_FORCE_PATH_STYLE: true,
		EMAIL_ENABLED: false,
		REQUIRE_EMAIL_VERIFICATION: false,
		EMAIL_DEBUG_LOG: false,
		ALLOW_SIGNUP: true,
		DISABLE_PWNED_CHECK: true,
		TRUSTED_PROXY_HEADER: undefined,
		TRUSTED_ORIGINS: undefined,
		SMTP_URL: undefined,
		EMAIL_FROM: undefined,
		CRON_SECRET: undefined,
		ALLOW_INSECURE_HTTP: false,
	},
}));

vi.mock("#/env", () => ({ env: mocks.env }));
vi.mock("#/lib/session.server", () => ({ requireUser: mocks.requireUser }));

import * as account from "#/features/auth/server/account";
import * as restore from "#/features/export/server/restore";
import * as goal from "#/features/goal/server/goal";
import * as measurements from "#/features/measurements/server/measurements";
import * as photos from "#/features/photos/server/photos";
import * as reminders from "#/features/reminders/server/reminders";
import * as settingsAccount from "#/features/settings/server/account";
import * as settings from "#/features/settings/server/settings";
import * as weights from "#/features/weights/server/weights";

type ProtectedServerFn = (options?: { data?: unknown }) => Promise<unknown>;

type RegistryEntry = {
	name: string;
	fn: ProtectedServerFn;
	data?: unknown;
};

const weightInput = { date: "2026-01-01", weightKg: 70 };
const goalInput = { targetWeightKg: 70 };

/**
 * Every authenticated server function across the seven feature modules.
 * Adding a new server function requires adding it here so the guard cannot
 * silently regress.
 */
const PROTECTED_SERVER_FNS: RegistryEntry[] = [
	// photos
	{
		name: "photos.requestPhotoUpload",
		fn: photos.requestPhotoUpload as unknown as ProtectedServerFn,
		data: { contentType: "image/jpeg", sizeBytes: 1000 },
	},
	{
		name: "photos.confirmPhotoUpload",
		fn: photos.confirmPhotoUpload as unknown as ProtectedServerFn,
		data: {
			key: "users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg",
			takenOn: "2026-01-01",
			contentType: "image/jpeg",
			sizeBytes: 1000,
		},
	},
	{
		name: "photos.updatePhotoDate",
		fn: photos.updatePhotoDate as unknown as ProtectedServerFn,
		data: { id: "photo-a", takenOn: "2026-01-01" },
	},
	{
		name: "photos.relinkPhotos",
		fn: photos.relinkPhotos as unknown as ProtectedServerFn,
		data: { photoIds: ["photo-a"], weightEntryId: "entry-a" },
	},
	{
		name: "photos.removePhoto",
		fn: photos.removePhoto as unknown as ProtectedServerFn,
		data: { id: "photo-a" },
	},
	{
		name: "photos.listPhotosPage",
		fn: photos.listPhotosPage as unknown as ProtectedServerFn,
		data: {},
	},
	{
		name: "photos.listPhotoDays",
		fn: photos.listPhotoDays as unknown as ProtectedServerFn,
	},
	{
		name: "photos.listPhotosForDay",
		fn: photos.listPhotosForDay as unknown as ProtectedServerFn,
		data: { date: "2026-01-01" },
	},
	{
		name: "photos.getPhoto",
		fn: photos.getPhoto as unknown as ProtectedServerFn,
		data: { id: "photo-a" },
	},
	{
		name: "photos.listPhotoPickerOptions",
		fn: photos.listPhotoPickerOptions as unknown as ProtectedServerFn,
	},
	// weights
	{
		name: "weights.listWeights",
		fn: weights.listWeights as unknown as ProtectedServerFn,
	},
	{
		name: "weights.listWeightsPage",
		fn: weights.listWeightsPage as unknown as ProtectedServerFn,
		data: {},
	},
	{
		name: "weights.listWeightMonths",
		fn: weights.listWeightMonths as unknown as ProtectedServerFn,
	},
	{
		name: "weights.listWeightsRange",
		fn: weights.listWeightsRange as unknown as ProtectedServerFn,
		data: {},
	},
	{
		name: "weights.getWeightStats",
		fn: weights.getWeightStats as unknown as ProtectedServerFn,
	},
	{
		name: "weights.createWeight",
		fn: weights.createWeight as unknown as ProtectedServerFn,
		data: weightInput,
	},
	{
		name: "weights.updateWeight",
		fn: weights.updateWeight as unknown as ProtectedServerFn,
		data: { id: "entry-a", ...weightInput },
	},
	{
		name: "weights.removeWeight",
		fn: weights.removeWeight as unknown as ProtectedServerFn,
		data: { id: "entry-a" },
	},
	{
		name: "weights.importWeights",
		fn: weights.importWeights as unknown as ProtectedServerFn,
		data: { entries: [weightInput] },
	},
	// export
	{
		name: "restore.restoreBackup",
		fn: restore.restoreBackup as unknown as ProtectedServerFn,
		data: {
			applySettings: false,
			backup: {
				version: 1,
				settings: null,
				goals: [],
				weights: [],
				measurements: [],
			},
		},
	},
	// goal
	{ name: "goal.getGoal", fn: goal.getGoal as unknown as ProtectedServerFn },
	{
		name: "goal.listGoals",
		fn: goal.listGoals as unknown as ProtectedServerFn,
	},
	{
		name: "goal.upsertGoal",
		fn: goal.upsertGoal as unknown as ProtectedServerFn,
		data: goalInput,
	},
	{
		name: "goal.startNewGoal",
		fn: goal.startNewGoal as unknown as ProtectedServerFn,
		data: goalInput,
	},
	{
		name: "goal.endGoal",
		fn: goal.endGoal as unknown as ProtectedServerFn,
	},
	// settings
	{
		name: "settings.getSettings",
		fn: settings.getSettings as unknown as ProtectedServerFn,
	},
	{
		name: "settings.updateSettings",
		fn: settings.updateSettings as unknown as ProtectedServerFn,
		data: { weightUnit: "KG" },
	},
	{
		name: "settings.updateHeight",
		fn: settings.updateHeight as unknown as ProtectedServerFn,
		data: { heightCm: 175 },
	},
	{
		name: "settings.updateWeeklySummary",
		fn: settings.updateWeeklySummary as unknown as ProtectedServerFn,
		data: { weeklySummary: true },
	},
	{
		name: "settings.updateSections",
		fn: settings.updateSections as unknown as ProtectedServerFn,
		data: { showBmi: false },
	},
	{
		name: "settings.updateLocale",
		fn: settings.updateLocale as unknown as ProtectedServerFn,
		data: { locale: "en" },
	},
	{
		name: "settings.deleteAccount",
		fn: settingsAccount.deleteAccount as unknown as ProtectedServerFn,
		data: { password: "secret-password" },
	},
	// account
	{
		name: "account.changePassword",
		fn: account.changePassword as unknown as ProtectedServerFn,
		data: {
			currentPassword: "old-password",
			newPassword: "new-password",
			revokeOtherSessions: false,
		},
	},
	{
		name: "account.requestEmailChange",
		fn: account.requestEmailChange as unknown as ProtectedServerFn,
		data: { newEmail: "new@example.com", currentPassword: "password" },
	},
	{
		name: "account.listSessions",
		fn: account.listSessions as unknown as ProtectedServerFn,
	},
	{
		name: "account.revokeSession",
		fn: account.revokeSession as unknown as ProtectedServerFn,
		data: { id: "session-a" },
	},
	{
		name: "account.revokeOtherSessions",
		fn: account.revokeOtherSessions as unknown as ProtectedServerFn,
	},
	// reminders
	{
		name: "reminders.getReminder",
		fn: reminders.getReminder as unknown as ProtectedServerFn,
	},
	{
		name: "reminders.saveReminder",
		fn: reminders.saveReminder as unknown as ProtectedServerFn,
		data: {
			enabled: true,
			timeOfDay: "08:00",
			weekdays: [1],
			timezone: "UTC",
			channel: "EMAIL",
		},
	},
	// measurements
	{
		name: "measurements.getMeasurements",
		fn: measurements.getMeasurements as unknown as ProtectedServerFn,
	},
	{
		name: "measurements.saveMeasurement",
		fn: measurements.saveMeasurement as unknown as ProtectedServerFn,
		data: { date: "2026-01-01", type: "WAIST", value: 80 },
	},
	{
		name: "measurements.removeMeasurement",
		fn: measurements.removeMeasurement as unknown as ProtectedServerFn,
		data: { id: "measurement-a" },
	},
];

/**
 * Invokes a server function inside a minimal Start storage context. Server
 * functions call executeMiddleware which reads the context even in unit tests.
 *
 * @param fn - Server function to invoke.
 * @param data - Optional input payload.
 * @returns The handler result.
 */
function invokeServerFn(
	fn: ProtectedServerFn,
	data?: unknown,
): Promise<unknown> {
	const request = new Request("http://localhost:3000/");
	return runWithStartContext(
		{
			getRouter: () => {
				throw new Error("Router is not available in server-fn auth tests");
			},
			request,
			startOptions: {},
			contextAfterGlobalMiddlewares: {},
			executedRequestMiddlewares: new Set(),
			handlerType: "serverFn",
		},
		() => (data === undefined ? fn() : fn({ data })),
	);
}

describe("authenticated server functions", () => {
	beforeEach(() => {
		mocks.requireUser.mockClear();
	});

	it.each(PROTECTED_SERVER_FNS)(
		"$name rejects anonymous callers with UNAUTHORIZED",
		async ({ fn, data }) => {
			await expect(invokeServerFn(fn, data)).rejects.toMatchObject({
				name: "AppError",
				code: "UNAUTHORIZED",
			});
			expect(mocks.requireUser).toHaveBeenCalled();
		},
	);
});
