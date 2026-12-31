// @vitest-environment node
import { describe, expect, it } from "vitest";

const runIntegration = process.env.S3_INTEGRATION === "true";

describe.skipIf(!runIntegration)(
	"S3 integration against a real endpoint",
	() => {
		it("uploads, reads, lists, and deletes through presigned URLs", async () => {
			// Imported lazily so a normal `npm test` run never loads S3 config.
			const {
				deleteAllUserObjects,
				headPhotoObject,
				listObjects,
				presignGet,
				presignPut,
				readPhotoHeader,
				userObjectPrefix,
			} = await import("./s3");

			const userId = `s3-integration-${crypto.randomUUID()}`;
			// A minimal JPEG header is enough to exercise the range read.
			const body = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6]);

			try {
				const { key, url } = await presignPut(userId, {
					contentType: "image/jpeg",
					sizeBytes: body.length,
				});

				for (const param of new URL(url).searchParams.keys()) {
					expect(param.toLowerCase()).not.toContain("checksum");
				}

				const upload = await fetch(url, {
					method: "PUT",
					body,
					headers: { "content-type": "image/jpeg" },
				});
				expect(upload.status).toBe(200);

				// The signed content-length must still reject a body of another size.
				const wrongSize = await presignPut(userId, {
					contentType: "image/jpeg",
					sizeBytes: body.length + 5,
				});
				const rejected = await fetch(wrongSize.url, {
					method: "PUT",
					body,
					headers: { "content-type": "image/jpeg" },
				});
				expect(rejected.status).toBe(403);

				const head = await headPhotoObject(userId, key);
				expect(head.ContentType).toBe("image/jpeg");
				expect(head.ContentLength).toBe(body.length);

				const header = await readPhotoHeader(userId, key);
				expect(Array.from(header)).toEqual(Array.from(body));

				const downloadUrl = await presignGet(userId, key, "image/jpeg");
				const download = await fetch(downloadUrl);
				expect(download.status).toBe(200);
				expect(download.headers.get("content-type")).toBe("image/jpeg");
				expect(new Uint8Array(await download.arrayBuffer())).toEqual(body);

				const objects = await listObjects(userObjectPrefix(userId));
				expect(objects.map((object) => object.key)).toContain(key);

				await deleteAllUserObjects(userId);
				expect(await listObjects(userObjectPrefix(userId))).toHaveLength(0);
			} finally {
				await deleteAllUserObjects(userId);
			}
		});
	},
);
