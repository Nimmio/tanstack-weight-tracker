# Plan: replace MinIO with Garage

Audience: a junior developer. Read the whole file once before you start. Work through the tasks **in order**, and make **one commit per task** (more are fine, fewer are not).

## 1. Why we are doing this

Short answer: yes, you understood correctly. The MinIO community edition is dead.

- Dec 2025: MinIO put the open-source repository into "maintenance mode".
- Feb 2026: the README says "no longer maintained". Apr 2026: the GitHub repo was archived (read-only).
- The last community release is `RELEASE.2025-10-15...`. There are no new binaries, images or security patches from MinIO. The official Docker Hub images are gone.
- Our compose files currently use `pgsty/silo` and `pgsty/mc`. These are a **third-party fork** (Silo) that only promises bug and security fixes, with no new features. It works today, but it is one person's side project. `security-plan.md` (Task 7) already says to ask about these images.

Garage (https://garagehq.deuxfleurs.fr) is an actively maintained, AGPL-3.0, S3-compatible store written in Rust. It is light (about 1 GB RAM), runs as one container and suits a single-node home server such as our Unraid box.

### Is Garage a safe replacement for *this app*?

Garage does not implement all of S3. I checked what the app uses (`src/lib/s3.ts`):

| What the app does | Garage support |
|---|---|
| Presigned `PUT` / `GET` URLs (SigV4) | Yes |
| `HeadObject`, `GetObject` with `Range` | Yes |
| `DeleteObject`, `DeleteObjects` | Yes |
| `ListObjectsV2` with pagination | Yes |
| Bucket CORS (`PutBucketCors`) | Yes |
| Path-style URLs (`S3_FORCE_PATH_STYLE=true`) | Yes |
| Lifecycle rules (planned in `security-plan.md` Task 11) | Only `Expiration` and `AbortIncompleteMultipartUpload`. That is enough for us. |
| Bucket policies / ACLs / versioning / object lock | **No**. We do not use any of them. Garage uses its own per-key, per-bucket permissions instead. Buckets are private by default. |

Conclusion: the app code should need little or no change. Most of the work is infrastructure, docs and a careful data migration for the Unraid install.

## 2. Ground rules

1. **Branch:** `git switch -c chore/minio-to-garage`. Never commit to `main` directly.
2. **One task = one commit**, using Conventional Commits (the repo history uses `type(scope): message`). Examples are given per task.
3. **Keep every commit green.** Before each commit run:
   ```bash
   npm run check && npx tsc --noEmit && npm test
   ```
   For infra commits also run `docker compose config -q` (and `docker compose -f docker-compose.unraid.yml --env-file .env.unraid.example config -q`, which may complain about empty required values; that is fine, a YAML syntax error is not).
4. **Pin images** by version **and** digest, the same way the current compose files do:
   ```bash
   docker buildx imagetools inspect dxflrs/garage:v2.6.0   # copy the "Digest:" line
   ```
   Use `image: dxflrs/garage:v2.6.0@sha256:<digest>`. Check https://garagehq.deuxfleurs.fr/download/ for the newest stable tag first. `v2.6.0` is the version I saw in the docs. If a newer one exists, use it and note it in the commit.
5. **Never commit real secrets.** Dev credentials are fine in `docker-compose.yml` (it is marked "DEVELOPMENT ONLY"). Production values only go in the untracked `.env`.
6. **Do not delete MinIO data on the Unraid box** until the "Cutover" task says you may.
7. If something in this plan does not match reality (a flag, a file name), **stop and ask**. Do not guess. The "Verify" items below mark the places where I could not test against a running Garage.

## 3. How Garage differs from MinIO (read this first)

| Topic | MinIO (now) | Garage (target) |
|---|---|---|
| S3 API port | 9000 | **3900** |
| Other ports | 9001 console | 3901 internal RPC, 3902 static website, 3903 admin API and web UI (since v2.6). **Do not publish 3901 or 3902.** Publish 3903 only on `127.0.0.1`, if at all. |
| Region | any (`us-east-1`) | whatever `s3_region` says in `garage.toml`; we set it to **`garage`** and set `S3_REGION=garage` in the app |
| Config | env vars | a `garage.toml` file (plus a few env vars) |
| Admin tool | `mc` (archived) | `garage` CLI inside the container, or the AWS CLI for S3-level calls |
| Credentials | any string | access key IDs look like `GK` + 24 hex characters, secrets are 64 hex characters. **Verify:** whether custom values via `GARAGE_DEFAULT_ACCESS_KEY` must match that format. Generate them in that format to be safe. |
| Container | has a shell and `curl` | minimal image: **no shell, no curl**. Healthchecks and init scripts cannot run inside it. |
| Bucket privacy | `mc anonymous set none` | nothing to do, buckets are private unless you turn on website mode |
| Metadata DB | n/a | use `db_engine = "sqlite"` (safer than LMDB after a power cut on a home server) |

Garage v2.3+ can create one key and one bucket at startup using `GARAGE_DEFAULT_ACCESS_KEY`, `GARAGE_DEFAULT_SECRET_KEY`, `GARAGE_DEFAULT_BUCKET` together with `garage server --single-node --default-bucket`. We use that. It removes the "create layout / key / bucket" ritual that older Garage tutorials show.

## 4. Task list

### Task 0: Baseline (no commit)

1. Create the branch (see rules).
2. Run `npm ci && npm run check && npx tsc --noEmit && npm test` and confirm it passes **before** you change anything. If it does not, tell the team lead.
3. `npm run infra:up`, start the app (`npm run dev`), register a user, upload a photo, view it, delete it. This is the behaviour you must preserve. Then `npm run infra:down`.

### Task 1: Garage config file for development

**Files:** new `docker/garage.toml`

```toml
# DEVELOPMENT ONLY
metadata_dir = "/var/lib/garage/meta"
data_dir = "/var/lib/garage/data"
db_engine = "sqlite"
replication_factor = 1

rpc_bind_addr = "[::]:3901"
rpc_public_addr = "127.0.0.1:3901"
# rpc_secret is passed through the GARAGE_RPC_SECRET env var in compose

[s3_api]
s3_region = "garage"
api_bind_addr = "[::]:3900"
root_domain = ".s3.garage.localhost"

[admin]
api_bind_addr = "[::]:3903"
# admin_token is passed through the GARAGE_ADMIN_TOKEN env var in compose
```

**Verify:** the exact option names against https://garagehq.deuxfleurs.fr/documentation/reference-manual/configuration/ for the version you pinned, and that `GARAGE_RPC_SECRET` / `GARAGE_ADMIN_TOKEN` are accepted. If not, put the secrets in the toml file (dev only).

Commit: `chore(infra): add dev garage.toml`

### Task 2: Replace the MinIO services in `docker-compose.yml`

**Files:** `docker-compose.yml`, new `docker/garage-cors.json`

Replace the `minio` and `minio-init` services with `garage` and `garage-init`, and rename the `minio-data` volume.

```yaml
  garage:
    image: dxflrs/garage:v2.6.0@sha256:<digest>
    container_name: weight-tracker-garage
    restart: unless-stopped
    command: ["/garage", "server", "--single-node", "--default-bucket"]
    environment:
      GARAGE_RPC_SECRET: "<64 hex chars, dev only>"
      GARAGE_ADMIN_TOKEN: dev-admin-token
      GARAGE_DEFAULT_ACCESS_KEY: GK<24 hex chars>
      GARAGE_DEFAULT_SECRET_KEY: <64 hex chars>
      GARAGE_DEFAULT_BUCKET: weight-tracker-photos
    ports:
      - "127.0.0.1:3900:3900"   # S3 API
      - "127.0.0.1:3903:3903"   # admin API + web UI
    volumes:
      - ./docker/garage.toml:/etc/garage.toml:ro
      - garage-meta:/var/lib/garage/meta
      - garage-data:/var/lib/garage/data
    healthcheck:
      test: ["CMD", "/garage", "status"]
      interval: 5s
      timeout: 5s
      retries: 10
```

Then the init service. It only has to apply CORS, because the bucket and key already exist. Use the official AWS CLI image (pinned by digest) and talk S3 to Garage:

```yaml
  garage-init:
    image: amazon/aws-cli:<version>@sha256:<digest>
    container_name: weight-tracker-garage-init
    depends_on:
      garage:
        condition: service_healthy
    environment:
      AWS_ACCESS_KEY_ID: <same as GARAGE_DEFAULT_ACCESS_KEY>
      AWS_SECRET_ACCESS_KEY: <same as GARAGE_DEFAULT_SECRET_KEY>
      AWS_DEFAULT_REGION: garage
    volumes:
      - ./docker/garage-cors.json:/cors.json:ro
    entrypoint: ["aws", "--endpoint-url", "http://garage:3900", "s3api", "put-bucket-cors",
                 "--bucket", "weight-tracker-photos", "--cors-configuration", "file:///cors.json"]
    restart: "no"
```

`docker/garage-cors.json` is the same rule as `docker/minio-cors.xml`, in JSON (the AWS CLI does not take XML):

```json
{
  "CORSRules": [
    {
      "AllowedOrigins": ["http://localhost:3000"],
      "AllowedMethods": ["GET", "PUT", "HEAD"],
      "AllowedHeaders": ["*"],
      "ExposeHeaders": ["ETag"],
      "MaxAgeSeconds": 3000
    }
  ]
}
```

**Verify (important):**
- `PutBucketCors` in Garage needs the key to have the **owner** permission on the bucket. Check whether the default key from `--default-bucket` has it. Run `docker compose exec garage /garage bucket info weight-tracker-photos`. If it does not, grant it with `/garage bucket allow --read --write --owner weight-tracker-photos --key <key name>`. Because the init container cannot run that command, fall back to a small `npm run infra:setup` script that does it with `docker compose exec`, and document it in the README.
- `/garage status` works as a healthcheck. If it does not, use another approach, for example a `garage-init` that waits for the admin `GET /health` endpoint.
- Run `docker compose down -v && npm run infra:up`. The `garage-init` container must exit with code 0 (`docker compose ps -a`).
- `aws --endpoint-url http://localhost:3900 s3api get-bucket-cors --bucket weight-tracker-photos` (with the dev key) must show the rule.
- An unsigned request must be refused: `curl -i http://localhost:3900/weight-tracker-photos/x` must return 403.

Keep `docker/minio-cors.xml` for now, because the Unraid file still uses the same rule. It gets deleted in Task 9.

Commit: `chore(infra): run Garage instead of MinIO in the dev stack`

### Task 3: Point the app at Garage

**Files:** `.env.example`, `.env.local` (local only, untracked), `src/env.ts`, `src/env.test.ts`, `src/lib/s3.test.ts`, `.github/workflows/ci.yml`

1. `.env.example`:
   ```
   # S3 / Garage
   S3_ENDPOINT=http://localhost:3900
   S3_REGION=garage
   S3_BUCKET=weight-tracker-photos
   S3_ACCESS_KEY=<same dev key as in docker-compose.yml>
   S3_SECRET_KEY=<same dev secret>
   # "true" for Garage and MinIO, "false" for AWS S3.
   S3_FORCE_PATH_STYLE=true
   ```
   Copy these into your own `.env.local`.
2. `src/env.ts` has `FORBIDDEN_PROD_VALUES = ["minioadmin", ...]`. **Keep `"minioadmin"`** there, because someone may still carry old credentials. Also add the dev Garage key and secret, so the "no default credentials in production" guard still fires for them. Do not remove the existing tests; add one for the new values.
3. `src/env.test.ts` and `src/lib/s3.test.ts` use `minioadmin` as fixture values. Rename the fixtures to neutral values such as `test-access-key`. Keep one test that proves `minioadmin` is still rejected in production.
4. `.github/workflows/ci.yml`: change `S3_ENDPOINT` to `http://localhost:3900`, `S3_REGION` to `garage`, and replace the `minioadmin` values. CI does not start an S3 server (the tests mock S3), so no service container is needed.
5. Run `npm test`.

Commit: `chore(config): switch S3 defaults from MinIO to Garage`

### Task 4: Make sure the app talks to Garage correctly (code, only if needed)

Run the app against the new dev stack and repeat the Task 0 smoke test: register, upload, view, delete. Also try uploading a `.txt` renamed to `x.jpg` (it must still be rejected, see `security-plan.md` Task 3).

The most likely trouble is **checksums**. Recent versions of the AWS SDK for JavaScript v3 add a CRC32 checksum to requests by default. If uploads or downloads fail with checksum or signature errors, add this to the `S3Client` in `src/lib/s3.ts`:

```ts
const s3 = new S3Client({
	endpoint: env.S3_ENDPOINT,
	region: env.S3_REGION,
	forcePathStyle: env.S3_FORCE_PATH_STYLE,
	requestChecksumCalculation: "WHEN_REQUIRED",
	responseChecksumValidation: "WHEN_REQUIRED",
	credentials: { /* unchanged */ },
});
```

Only add it if you actually see the problem, and say so in the commit message. Add a short comment explaining why the options exist. If everything works, skip this task and write "no code change needed" in your PR.

Also check the browser dev tools network tab for CORS errors during upload. If there are any, fix `docker/garage-cors.json` (Task 2), not the app.

Commit (only if you changed code): `fix(s3): relax SDK checksum mode for Garage compatibility`

### Task 5: Optional but recommended, an integration test against real Garage

Unit tests mock S3, so they cannot catch problems like Task 4. Add a Vitest integration test (for example `src/lib/s3.integration.test.ts`) that runs only when `S3_INTEGRATION=true` and:

1. `presignPut` → `fetch(url, { method: "PUT", body })`
2. `headPhotoObject`, `readPhotoHeader`
3. `presignGet` → `fetch(url)` returns the same bytes
4. `listObjects`, `deleteAllUserObjects`, and checks that the prefix is empty

Skip it by default (`describe.skipIf(...)`) so `npm test` stays fast and CI stays unchanged. Document the command in the README.

Commit: `test(s3): add opt-in integration test against a real S3 endpoint`

### Task 6: Unraid / production compose

**Files:** `docker-compose.unraid.yml`, `.env.unraid.example`

Same idea as Task 2, with these differences:

- Credentials come from `.env` (`S3_ACCESS_KEY`, `S3_SECRET_KEY`) and must be in Garage's format (`GK` + 24 hex / 64 hex). Document how to generate them in `.env.unraid.example`:
  ```bash
  echo "GK$(openssl rand -hex 12)"   # access key
  openssl rand -hex 32               # secret key
  ```
  Also add `GARAGE_RPC_SECRET` (`openssl rand -hex 32`) and `GARAGE_ADMIN_TOKEN` (`openssl rand -base64 32`) as required values (`${VAR:?message}`).
- Put a production `docker/garage.unraid.toml` (or `docker/garage.toml` shared with dev) into the repo. Persist `/var/lib/garage/meta` and `/var/lib/garage/data` under `${APPDATA}/garage/meta` and `${APPDATA}/garage/data`. Metadata on an SSD or cache pool is better, if the box has one.
- Ports: publish **only** `3900` (S3, `${BIND_ADDRESS}`). Publish `3903` only on `127.0.0.1`, or do not publish it. This is an improvement over the current file, which exposes the MinIO console on every interface.
- `garage-init` generates the CORS JSON from `APP_URL` at start (like `minio-init` does today). Use the AWS CLI image, with a small `sh -c` script that writes the JSON with `$${APP_URL}` and runs `put-bucket-cors`. Keep `AllowedMethods` at `GET, PUT, HEAD`, and prefer `AllowedHeaders: ["Content-Type"]` over `*` (see `security-plan.md` Task 12).
- Keep `S3_PUBLIC_URL` semantics: it must be the browser-reachable address with port **3900**. Update `.env.unraid.example` (`http://192.168.1.50:3900`). Because the value is baked into the image CSP, the app image must be rebuilt (`docker compose ... up -d --build`).
- App service: `S3_REGION: ${S3_REGION:-garage}`, `depends_on: garage-init: condition: service_completed_successfully`.

Validate with `docker compose -f docker-compose.unraid.yml --env-file <a filled-in copy of .env.unraid.example> config`.

Commit: `chore(infra): run Garage instead of MinIO in the Unraid stack`

### Task 7: Migration runbook for existing data

Existing installs have photos in MinIO. The database stores each photo's object key (`photo.s3Key`), so **keys must be copied unchanged**. Write `docs/garage-migration.md` with the steps below, then test them on a throw-away copy of your own dev data first.

**Strategy:** run MinIO and Garage side by side, copy with `rclone`, verify, switch the app, keep MinIO as a backup for a while. (`mc` is archived, so we do not use it.)

1. **Back up first.** Stop the app. Copy `${APPDATA}/minio` and dump Postgres (`docker exec weight-tracker-db pg_dump -U weight weight_tracker > backup.sql`).
2. **Start Garage next to MinIO.** Run the new compose with the old `minio` service temporarily left in under a different host port, or run a second compose project. They use different ports (9000 vs 3900), so they do not clash.
3. **Configure rclone** (run it in a container, nothing to install on the host):
   ```ini
   [minio]
   type = s3
   provider = Minio
   endpoint = http://<host>:9000
   access_key_id = <old key>
   secret_access_key = <old secret>

   [garage]
   type = s3
   provider = Other
   endpoint = http://<host>:3900
   region = garage
   access_key_id = <new key>
   secret_access_key = <new secret>
   ```
4. **Dry run:** `rclone sync minio:weight-tracker-photos garage:weight-tracker-photos --dry-run -v`
5. **Real copy:** `rclone copy minio:weight-tracker-photos garage:weight-tracker-photos --progress`. Use `copy`, not `sync`, so a mistake never deletes anything.
6. **Verify:** `rclone check minio:weight-tracker-photos garage:weight-tracker-photos --one-way`. It must report 0 differences. Also compare `rclone size` on both sides. Then check in SQL that every `photo.s3Key` exists in Garage (a small script using `headPhotoObject`, or `rclone lsf garage:weight-tracker-photos --recursive` compared to `SELECT "s3Key" FROM "Photo"`; check the real table name in `prisma/schema.prisma`).
7. **Cutover:** stop the app, run the copy once more to catch late uploads, update `.env` (new endpoint, port, region, credentials), rebuild and start the stack, then open an old photo and upload a new one.
8. **Rollback plan** (write this in the doc): if anything fails, stop the stack, restore the old `.env` and the old compose file, and start MinIO again. MinIO data was never modified, so rollback is safe at any time before step 9.
9. **Cleanup after at least 2 weeks without issues:** remove the MinIO container and the `${APPDATA}/minio` directory.

Because the app is a single-user or few-user install, a short maintenance window (app stopped during steps 5 to 7) is the simplest and safest approach. Do not try to do a live migration.

Commit: `docs: add MinIO to Garage data migration runbook`

### Task 8: Update the documentation

**Files:** `README.md`, `docs/unraid.md`, `docs/s3-cors.md`, `docs/deployment.md`, `docs/security-review.md`, `security-plan.md`, `Dockerfile` (comment only)

Search with `grep -rniE "minio|9000|9001|\bmc\b" --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=.output .` and fix each hit:

- Tech list, ports (`9000/9001` → `3900`), the `S3_ENDPOINT` and `S3_FORCE_PATH_STYLE` table entries.
- README line "MinIO is only for local development": rewrite to say Garage is used for local development and self-hosting, and that any S3-compatible service works.
- `docs/unraid.md`: container list, data directories (`{postgres,garage}`), troubleshooting (`minio-init` → `garage-init`), the new key format, and a link to `docs/garage-migration.md`.
- `docs/s3-cors.md`: the "Local MinIO" section becomes "Local Garage", showing `docker/garage-cors.json`.
- `docs/security-review.md`: it quotes `mc anonymous get`. Add a note that this was written for MinIO, and describe the Garage equivalent (unsigned request returns 403). Do not rewrite history in a dated review; add a short addendum instead.
- `security-plan.md`: the MinIO console URL in Task 3 and Task 11, and the third-party `pgsty/*` images item in Task 8. Mark that item as resolved by this migration.
- Mention in the README that the Garage web UI is at http://localhost:3903 (log in with the admin token).

Commit: `docs: replace MinIO references with Garage`

### Task 9: Remove the leftovers

1. `git rm docker/minio-cors.xml`
2. Rerun the grep from Task 8. The only remaining `minio` hits should be the intentional ones (`"minioadmin"` in the production guard, its test, the migration runbook and this plan).
3. Fresh-clone check: `git stash -u` (or clone into `/tmp/opencode`), then `npm ci`, `npm run infra:up`, `npm run dev`, and do the smoke test again from nothing. Also run `npm run test:e2e` if Playwright is set up locally.
4. Run the full pipeline: `npm run check && npx tsc --noEmit && npm test && npm run build`.

Commit: `chore: remove MinIO leftovers`

### Task 10: Pull request

Open a PR titled `chore: replace MinIO with Garage` that has:

- a short motivation (link to this file);
- the list of tasks/commits;
- the results of your manual smoke test (upload, view, delete, CORS, 403 on unsigned requests);
- anything you had to change from this plan (flags, checksum options, owner permission);
- a note that the production cutover follows `docs/garage-migration.md` and is **not** part of the merge itself.

Do not squash away the per-task commits, unless the team lead asks for it.

## 5. Definition of done

- [ ] `npm run infra:up` starts Postgres and Garage. `garage-init` exits 0.
- [ ] Upload, view and delete of a photo works in the browser with no CORS errors.
- [ ] An unsigned request to the bucket returns 403.
- [ ] `npm run check`, `npx tsc --noEmit`, `npm test` and `npm run build` pass; CI is green.
- [ ] No compose file uses `pgsty/*` or any MinIO image.
- [ ] The Unraid compose publishes only the S3 port to the network, and uses non-default credentials.
- [ ] `docs/garage-migration.md` exists, and was rehearsed on a copy of real data.
- [ ] Documentation no longer tells people to use MinIO.

## 6. Risks and things to remember

- **Garage is AGPL-3.0**, the same as MinIO's old licence. We run it unmodified as a separate service, so nothing changes for this app's code.
- **No versioning or object lock.** Deleted photos are gone for good, so backups matter. Back up `${APPDATA}/garage` (stop the container or use `garage meta snapshot` first; read the Garage docs section "Recovering from failures") together with the Postgres dump.
- **Single node means no redundancy.** `replication_factor = 1` is fine for a home server with backups, not a replacement for them.
- **Upgrades:** Garage has documented upgrade steps between versions (see "Upgrading Garage" in the docs). Never just bump the image tag across a major version without reading them.
- **Admin token and RPC secret are secrets.** Treat them like `BETTER_AUTH_SECRET`.
- **The `security-plan.md` tasks interact with this one.** Task 11 (account deletion and cleanup) can use a Garage lifecycle rule for pending uploads, because `Expiration` with a prefix filter is supported. Task 12 (CORS) applies to `docker/garage-cors.json`.
