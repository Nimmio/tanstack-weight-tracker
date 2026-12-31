# Kubernetes (k3s, Tailscale-only)

This guide covers building the image and running the Weight Tracker on a
Tailscale-only k3s cluster where Garage is reachable from pods on an in-cluster
Service URL and from browsers on a tailnet HTTPS URL.

## Image build

The image is built by `.github/workflows/image.yml`. It runs on tags matching
`v*.*.*` and on manual `workflow_dispatch` (dispatch must target a `vX.Y.Z` tag).

The workflow reads one **repository variable**:

| Name | Value |
| --- | --- |
| `S3_PUBLIC_ENDPOINT` | Browser-facing S3 URL, for example `https://garage-s3.taild5c52.ts.net`. Required; the workflow fails with an error if it is empty. |

Set it under **Settings → Secrets and variables → Actions → Variables**. The
value is passed as the Docker build argument `S3_ENDPOINT`, because the build
bakes that origin into the Content-Security-Policy (`img-src`, `connect-src`).

Tags pushed to `ghcr.io/nimmio/tanstack-weight-tracker`:

- `X.Y.Z` (the git tag without the leading `v`)
- `sha-<short>` (short git commit SHA)

The job also writes the image digest to the workflow run summary. Builds are
`linux/amd64` only, with provenance enabled. To pin deployments, reference the
image by digest:

```text
ghcr.io/nimmio/tanstack-weight-tracker@sha256:<digest>
```

A local build for testing:

```bash
docker build \
  --build-arg S3_ENDPOINT=https://garage-s3.taild5c52.ts.net \
  -t weight-tracker .
```

## Split browser and server S3 endpoints

`S3_ENDPOINT` is the browser-facing URL. Presigned PUT/GET URLs are signed for
this host, and the CSP only allows this origin. Pods cannot resolve or reach
the tailnet URL, so set `S3_INTERNAL_ENDPOINT` to the in-cluster Garage URL
(for example `http://garage.garage.svc:3900`) for all server-side commands
(list, head, get, put/copy, delete). If `S3_INTERNAL_ENDPOINT` is unset the
server falls back to `S3_ENDPOINT`, which is what Docker Compose/Unraid does.

The HTTPS production check applies to the browser-facing URLs
`BETTER_AUTH_URL` and `S3_ENDPOINT` only; `S3_INTERNAL_ENDPOINT` may be plain
HTTP on the private cluster network.

## Runtime environment variables

All variables are validated in `src/env.ts` on startup. Required unless marked
optional.

| Variable | Required | Notes |
| --- | --- | --- |
| `NODE_ENV` | image sets `production` | Keep `production` to enable hardened checks and rate limits. |
| `PORT` / `HOST` | image sets `3000` / `0.0.0.0` | Override only if you change the container port. |
| `DATABASE_URL` | yes | PostgreSQL connection string, e.g. `postgresql://weight:<pw>@postgres.garage.svc:5432/weight_tracker`. |
| `BETTER_AUTH_URL` | yes | Public app origin, e.g. `https://weight-tracker.taild5c52.ts.net`. Must be HTTPS unless `ALLOW_INSECURE_HTTP=true`. |
| `BETTER_AUTH_SECRET` | yes | At least 32 chars, high entropy (`openssl rand -base64 32`). |
| `S3_ENDPOINT` | yes | Browser-facing URL (`https://garage-s3.taild5c52.ts.net`). Must equal the build arg baked into the image/CSP. |
| `S3_INTERNAL_ENDPOINT` | optional | In-cluster URL (`http://garage.garage.svc:3900`). Strongly recommended on k3s. |
| `S3_REGION` | yes | `garage` for Garage. |
| `S3_BUCKET` | yes | Private photo bucket. |
| `S3_ACCESS_KEY` | yes | Garage access key (`GK...`). |
| `S3_SECRET_KEY` | yes | Garage secret key; at least 24 chars in production. |
| `S3_FORCE_PATH_STYLE` | no (default `true`) | `true` for Garage/MinIO. |
| `ALLOW_INSECURE_HTTP` | set `false` | Keep `false` on the tailnet HTTPS setup. |
| `ALLOW_SIGNUP` | no (default `true`) | Set `false` after creating accounts. |
| `TRUSTED_PROXY_HEADER` | optional | See below. Leave unset unless the proxy overwrites it. |
| `TRUSTED_ORIGINS` | optional | Comma-separated extra browser origins allowed to call Better Auth. `BETTER_AUTH_URL` is always allowed. |
| `DISABLE_PWNED_CHECK` | no (default `false`) | Set `true` for an offline install. |
| `EMAIL_ENABLED` | no (default `false`) | Requires `SMTP_URL` and `EMAIL_FROM` when `true`. |
| `REQUIRE_EMAIL_VERIFICATION` | no (default `true`) | Only applies when email is enabled. |
| `EMAIL_DEBUG_LOG` | no (default `false`) | Redacted delivery hints in logs. |
| `SMTP_URL` | optional | `smtp://...` or `smtps://...`; requires `EMAIL_FROM`. |
| `EMAIL_FROM` | optional | Sender address, e.g. `Weight Tracker <noreply@example.com>`. |
| `CRON_SECRET` | optional | At least 32 chars; protects `POST /api/cron/reminders`. |
| `VITE_APP_TITLE` | optional | Client-side title override, baked at build time. |

The entrypoint also reads `RUN_MIGRATIONS` (default `true`), see below. Put
secrets (`DATABASE_URL`, `BETTER_AUTH_SECRET`, `S3_ACCESS_KEY`,
`S3_SECRET_KEY`, `SMTP_URL`, `CRON_SECRET`) in a Kubernetes `Secret`; the rest
can be plain `env` values in the Deployment.

`BETTER_AUTH_URL` must be the exact browser origin: Better Auth uses it as
`baseURL` and as a trusted origin for cookies/CSRF.

## TRUSTED_PROXY_HEADER and Tailscale

`TRUSTED_PROXY_HEADER` is used only for Better Auth rate limiting
(`ipAddressHeaders` in `src/lib/auth.ts`). The app does not otherwise read
`X-Forwarded-For`.

- If the Tailscale proxy is the only path to the app (a ClusterIP Service not
  exposed directly) and it **overwrites** any client-supplied
  `X-Forwarded-For` with the real tailnet client IP, you may set
  `TRUSTED_PROXY_HEADER=x-forwarded-for`. This gives per-client sign-in rate
  limits instead of one shared bucket per path.
- If the proxy appends to an existing `X-Forwarded-For` or you are unsure,
  leave `TRUSTED_PROXY_HEADER` unset. A client could otherwise spoof the header
  to mint fresh rate-limit buckets. With it unset, Better Auth falls back to
  one coarse shared bucket per path, which is safer but shared across clients.

Verify how your Tailscale ingress (`tailscale serve` / proxy) handles inbound
`X-Forwarded-For` before enabling it.

## Migrations on startup (RUN_MIGRATIONS)

`docker/entrypoint.sh` runs `prisma migrate deploy` before starting the server
when `RUN_MIGRATIONS=true` (the default). The container is otherwise stateless
and can run with a read-only root filesystem.

Run a **single replica** with `RUN_MIGRATIONS=true`, and use the `Recreate`
deployment strategy (or `RollingUpdate` with `maxUnavailable: 1`,
`maxSurge: 0`) so two pods do not run migrations concurrently. If you want
multiple replicas or zero-downtime rollouts, set `RUN_MIGRATIONS=false` on the
Deployment and run migrations once from a Kubernetes `Job` (or an init
container) using the same image before rolling out.

## S3 bucket CORS

Presigned uploads/downloads go directly from the browser to `S3_ENDPOINT`, so
the bucket needs CORS rules whose origin is the `BETTER_AUTH_URL` origin:

```json
{
  "CORSRules": [
    {
      "AllowedOrigins": ["https://weight-tracker.taild5c52.ts.net"],
      "AllowedMethods": ["GET", "PUT", "HEAD"],
      "AllowedHeaders": ["*"],
      "ExposeHeaders": ["ETag"],
      "MaxAgeSeconds": 3000
    }
  ]
}
```

`AllowedOrigins` must be the bare origin (scheme + host, no path). `ExposeHeaders`
must include `ETag` because the upload flow reads it after the presigned PUT.
`AllowedHeaders` should be `["*"]`: the browser sends `Content-Type` and other
headers the S3 SDK signs, and Garage rejects the preflight unless they are
allowed.

The S3 client sets `requestChecksumCalculation: "WHEN_REQUIRED"` and
`responseChecksumValidation: "WHEN_REQUIRED"` so the AWS SDK does not add its
default `x-amz-checksum-crc32` (computed over an empty body) and
`x-amz-sdk-checksum-algorithm` parameters to presigned URLs. Garage rejects
those checksums, and the extra signed headers/query parameters also break
browser uploads.

## Health endpoint

`GET /api/healthz` returns `200` with body `ok`. It does not query PostgreSQL or
S3, so it is a cheap liveness probe. For a readiness check that also verifies
the database, use `GET /api/healthz?deep=1`, which runs `SELECT 1` and returns
`503` when PostgreSQL is unreachable:

```yaml
livenessProbe:
  httpGet:
    path: /api/healthz
    port: 3000
  initialDelaySeconds: 30
  periodSeconds: 10
readinessProbe:
  httpGet:
    path: /api/healthz?deep=1
    port: 3000
  periodSeconds: 10
```

## Container hardening

The image runs as the `node` user (uid 1000). It works with
`readOnlyRootFilesystem: true` as long as `/tmp` is writable:

```yaml
securityContext:
  runAsNonRoot: true
  runAsUser: 1000
  runAsGroup: 1000
  readOnlyRootFilesystem: true
  allowPrivilegeEscalation: false
  capabilities:
    drop: ["ALL"]
volumeMounts:
  - name: tmp
    mountPath: /tmp
volumes:
  - name: tmp
    emptyDir: {}
```

This was verified against a locally built image: with `--read-only --tmpfs /tmp`
as uid 1000, `prisma migrate deploy` and the Nitro server start cleanly and
`/api/healthz` returns `200`. Neither the Prisma CLI nor Node writes to `HOME`
in this setup, so no extra writable path is required beyond `/tmp`. If a future
dependency needs a writable cache, mount an `emptyDir` at that path or set
`HOME=/tmp`.
