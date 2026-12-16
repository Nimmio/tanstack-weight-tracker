// @vitest-environment node
import { Readable } from "node:stream";
import { unzipSync } from "fflate";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ExportData } from "./export.service";
import { createExportZipStream } from "./export.zip";

const mocks = vi.hoisted(() => ({
	getPhotoObjectStream: vi.fn(),
}));

vi.mock("#/lib/s3", () => ({
	getPhotoObjectStream: mocks.getPhotoObjectStream,
}));

const data: ExportData = {
	json: {
		version: 1,
		exportedAt: "2026-01-01T00:00:00.000Z",
		user: {
			id: "user-a",
			name: "Ada",
			email: "ada@example.com",
			emailVerified: true,
			createdAt: "2026-01-01T00:00:00.000Z",
		},
		settings: null,
		goal: null,
		goals: [],
		weights: [],
		measurements: [],
		photos: [
			{
				id: "photo-1",
				takenOn: "2026-01-01",
				weightEntryId: null,
				angle: "FRONT",
				note: "Tagged",
				contentType: "image/jpeg",
				sizeBytes: 4,
				createdAt: "2026-01-01T00:00:00.000Z",
				file: "photos/2026-01-01-photo-1.jpg",
			},
		],
		reminders: null,
	},
	csv: '"date","weight (kg)","note"\n',
	photos: [
		{
			id: "photo-1",
			s3Key: "users/user-a/photos/pid.jpg",
			file: "photos/2026-01-01-photo-1.jpg",
			takenOn: "2026-01-01",
			contentType: "image/jpeg",
			sizeBytes: 4,
			weightEntryId: null,
			angle: "FRONT",
			note: "Tagged",
			createdAt: "2026-01-01T00:00:00.000Z",
		},
	],
	totalPhotoBytes: 4,
};

describe("createExportZipStream", () => {
	beforeEach(() => {
		mocks.getPhotoObjectStream.mockReset();
		mocks.getPhotoObjectStream.mockImplementation(() =>
			Promise.resolve(Readable.from([Buffer.from("jpeg")])),
		);
	});

	it("streams JSON, CSV, and photos into a valid ZIP", async () => {
		const stream = createExportZipStream("user-a", data);
		const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
		const files = unzipSync(bytes);
		const decoder = new TextDecoder();

		expect(Object.keys(files).sort()).toEqual([
			"photos/2026-01-01-photo-1.jpg",
			"weight-tracker.json",
			"weights.csv",
		]);
		expect(decoder.decode(files["photos/2026-01-01-photo-1.jpg"])).toBe("jpeg");
		expect(decoder.decode(files["weights.csv"])).toBe(
			'"date","weight (kg)","note"\n',
		);
		expect(
			JSON.parse(
				decoder.decode(files["weight-tracker.json"] ?? new Uint8Array()),
			).user.email,
		).toBe("ada@example.com");
		expect(mocks.getPhotoObjectStream).toHaveBeenCalledWith(
			"user-a",
			"users/user-a/photos/pid.jpg",
		);
	});
});
