# Running on Unraid (Docker Compose)

This is a self-hosted, single-user setup for a home LAN, optionally reachable
over Tailscale. It runs three containers: PostgreSQL, Garage (private photo
storage), and the app itself. Everything persists under
`/mnt/user/appdata/weight-tracker`.

> This is not the hardened public-internet setup from
> [deployment.md](deployment.md). `ALLOW_INSECURE_HTTP=true` and
> `REQUIRE_EMAIL_VERIFICATION=false` are for a trusted, private network only.
> Prefer HTTPS even there: Tailscale `serve`, or a Caddy/Traefik sidecar, keeps
> session cookies and presigned photo URLs out of clear text. Plain HTTP on a
> shared Wi-Fi or LAN exposes both.
>
> There is no reverse proxy in this compose file. Leave
> `TRUSTED_PROXY_HEADER` unset so a client cannot spoof `X-Forwarded-For` to
> escape the rate limiter. If you add a proxy, configure it to overwrite the
> header and set `TRUSTED_PROXY_HEADER=x-forwarded-for`.

Upgrading an existing install that still uses MinIO? Follow
[garage-migration.md](garage-migration.md) before changing the compose file.

## 1. Get the code onto Unraid

SSH into the Unraid box and clone the repository somewhere persistent:

```bash
mkdir -p /mnt/user/appdata/weight-tracker
git clone <your-repo-url> /mnt/user/appdata/weight-tracker/src
cd /mnt/user/appdata/weight-tracker/src
```

## 2. Create the environment file

```bash
cp .env.unraid.example .env
```

Edit `.env` and set:

- `APP_URL` — the address you will type in the browser. Example:
  `http://192.168.1.50:3000`. Find the host IP with `ip -4 addr`.
- `APP_PORT` — the host port to publish. If 3000 is already taken on the host,
  pick another (for example `3100`) and use the same port in `APP_URL`.
- `S3_PUBLIC_URL` — the address the browser uses to reach Garage (S3 API), same
  host with port `3900`: `http://192.168.1.50:3900`.
- `BETTER_AUTH_SECRET` — `openssl rand -base64 32`
- `POSTGRES_PASSWORD` — `openssl rand -hex 24` (hex avoids URL-encoding issues)
- `S3_ACCESS_KEY` / `S3_SECRET_KEY` — Garage credentials. The access key must
  look like `GK` + 24 hex characters: `echo "GK$(openssl rand -hex 12)"`. The
  secret is 64 hex characters: `openssl rand -hex 32`.
- `GARAGE_RPC_SECRET` — `openssl rand -hex 32`
- `GARAGE_ADMIN_TOKEN` — `openssl rand -base64 32`
- `ALLOW_SIGNUP` — `true` for the first start, then `false` once your accounts
  exist. This closes the registration endpoint.

Leave `EMAIL_DEBUG_LOG=false`. Reset tokens are bearer credentials and are no
longer written to the container log. Generate a one-time reset link on the host
instead (see Troubleshooting).

Leave `APP_BUILD_CONTEXT` commented out when running from the repository root.

`S3_PUBLIC_URL` is compiled into the app's Content-Security-Policy, so if you
change it later you must rebuild the image (step 3), not just restart.

## 3. Build and start

```bash
docker compose -f docker-compose.unraid.yml up -d --build
```

The app container applies Prisma migrations on startup, then serves on port
`3000`. Watch the first boot:

```bash
docker logs -f weight-tracker-app
```

Open `http://<APP_URL host>:3000` and sign up. Because
`REQUIRE_EMAIL_VERIFICATION=false`, no email is needed to sign in.

### Using the Unraid "Docker Compose" plugin

The plugin runs compose files from
`/boot/config/plugins/compose.manager/projects/<stack>/`.

1. Add a new stack named `weight-tracker`.
2. Open its compose file and paste the contents of
   `docker-compose.unraid.yml`.
3. Put the same values from `.env` into the stack's environment variable editor,
   and set `APP_BUILD_CONTEXT=/mnt/user/appdata/weight-tracker/src` so the plugin
   can find the Dockerfile (build context `.` would point at the plugin folder,
   not the repo).
4. Start the stack with "Compose Up". The first start builds the image and can
   take several minutes.

If the plugin's environment editor is awkward, it also reads a `.env` file in
the stack directory; copy `.env.unraid.example` there as `.env`.

## 4. Tailscale (optional)

The simplest option is Unraid's host-level Tailscale integration, not a compose
sidecar:

1. Enable Tailscale in Unraid (`Settings → Tailscale`), log in, and note the
   address from `tailscale ip -4` (for example `100.101.102.103`).
2. Set both URLs in `.env` to that address:

   ```env
   APP_URL=http://100.101.102.103:3000
   S3_PUBLIC_URL=http://100.101.102.103:3900
   ```

3. Rebuild and restart so the new S3 URL lands in the CSP:

   ```bash
   docker compose -f docker-compose.unraid.yml up -d --build
   ```

4. Keep `BIND_ADDRESS=0.0.0.0` to reach the app over both LAN and Tailscale, or
   set `BIND_ADDRESS=100.101.102.103` to expose it **only** on the tailnet.

**Use one canonical address.** Better Auth validates the request origin against
`APP_URL`. If `APP_URL` is the Tailscale IP but you browse via the LAN IP (or
the other way round), sign-in and cookies will fail. To switch addresses, update
`.env`, rebuild, and use the new address consistently. Tailscale MagicDNS names
work too, but the plain tailnet IP is the least surprising.

## Updating

```bash
cd /mnt/user/appdata/weight-tracker/src
git pull
docker compose -f docker-compose.unraid.yml up -d --build
```

Migrations run automatically in the entrypoint. Postgres and Garage data are in
`/mnt/user/appdata/weight-tracker/{postgres,garage}` — back those up. Garage has
no versioning, so deleted photos are gone; include the metadata and data
directories in your backups.

## Troubleshooting

- **`Refusing to start: ... must use https`** — `ALLOW_INSECURE_HTTP` is not
  `true` in the app container's environment.
- **`set ... in .env` error from compose** — a required value in `.env` is
  empty; check `BETTER_AUTH_SECRET`, `POSTGRES_PASSWORD`, `S3_ACCESS_KEY`,
  `S3_SECRET_KEY`, `GARAGE_RPC_SECRET`, `GARAGE_ADMIN_TOKEN`, `APP_URL`,
  `S3_PUBLIC_URL`.
- **Sign-in fails / origin errors** — you are browsing a different host/port
  than `APP_URL`. Use the exact configured URL.
- **Photos fail to upload or show** — `S3_PUBLIC_URL` must be reachable from the
  browser and match the value used at build time (rebuild after changing it).
  The bucket CORS rule is refreshed by `garage-init` on every stack start using
  `APP_URL` as the allowed origin.
- **Garage refuses the access key** — Garage keys look like `GK` + 24 hex
  characters. Regenerate with `echo "GK$(openssl rand -hex 12)"` and
  `openssl rand -hex 32`. To move existing photos from MinIO, follow
  [garage-migration.md](garage-migration.md).
- **Garage web UI** — published on `127.0.0.1:3903` only. Open it from the
  Unraid host (for example over SSH port forwarding) and log in with
  `GARAGE_ADMIN_TOKEN`.
- **Forgot password** — reset tokens are never logged. With a real mail
  provider, use the normal flow. Without one, generate a one-time link on the
  host and give it to the account owner:

  ```bash
  docker exec -it weight-tracker-app npm run user:reset-link -- user@example.com
  ```

  The link is valid for one hour and is printed only to that terminal.
- **`docker compose` says `services.app.build.context` missing** — set
  `APP_BUILD_CONTEXT` to the absolute repository path.
