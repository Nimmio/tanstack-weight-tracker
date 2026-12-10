# Migrating existing photos from MinIO to Garage

This runbook moves an existing self-hosted install from the old MinIO stack to
Garage **without changing object keys**. The app stores each photo's key in
`photo."s3Key"` (the Prisma model `Photo` maps to the table `photo`), so the
copy must preserve keys exactly.

Strategy: run MinIO and Garage side by side, copy with `rclone`, verify, switch
the app, then keep MinIO as a read-only backup for a while. `mc` is archived, so
we do not use it. This is a single-user or small-user install: stop the app for
the copy and cutover. Do not attempt a live migration.

## 0. Before you start

- Plan a short maintenance window. The app can stay online while you seed
  Garage, but stop it for the final copy and cutover (steps 5 and 7).
- You need the old MinIO credentials and the new Garage credentials from the
  target `.env`.
- Keep both stacks on the same Docker host. They use different ports
  (`9000` for MinIO, `3900` for Garage) so they do not clash.
- Read [Recovering from failures](https://garagehq.deuxfleurs.fr/documentation/operations/recovering/)
  and [Upgrading Garage](https://garagehq.deuxfleurs.fr/documentation/operations/upgrading/)
  once before operating on real data.

## 1. Back up first

Stop the app, then copy the whole MinIO data directory and dump PostgreSQL:

```bash
docker compose -f docker-compose.unraid.yml stop app

# Adjust APPDATA and container names to match your install.
sudo tar -C /mnt/user/appdata/weight-tracker -czf minio-backup.tgz minio

docker exec weight-tracker-db \
  pg_dump -U weight weight_tracker > weight-tracker-db.sql
```

Store both files somewhere other than the host's appdata share. Do not delete
`/mnt/user/appdata/weight-tracker/minio` yet.

## 2. Start Garage next to MinIO

Use the new `docker-compose.unraid.yml` but keep the old MinIO service running
during the copy. The simplest way is a temporary copy of the old compose file
with only the `minio` service (and its volume), started as its own Compose
project:

```bash
docker compose -p wt-old-minio -f docker-compose.minio-legacy.yml up -d minio
```

If you still have the previous compose file in git history, check it out to a
temporary file. The old service must keep using the existing
`${APPDATA}/minio` directory as `/data`.

Start the new Garage stack:

```bash
docker compose -f docker-compose.unraid.yml up -d garage
docker compose -f docker-compose.unraid.yml ps
```

`garage-init` exits after applying CORS. It is fine if it has not run yet; it
runs again on the next stack start. Garage must be healthy and the bucket
`weight-tracker-photos` must exist:

```bash
docker compose -f docker-compose.unraid.yml exec garage \
  /garage bucket info weight-tracker-photos
```

The default key must have `RWO` (read, write, owner) for this bucket. PutBucketCors
requires the owner permission.

## 3. Configure rclone

Run rclone in a container so nothing has to be installed on the Unraid host.
Create `rclone.conf` on the host (for example in
`/mnt/user/appdata/weight-tracker/`), readable only by root:

```ini
[minio]
type = s3
provider = Minio
endpoint = http://<host>:9000
access_key_id = <old MinIO key>
secret_access_key = <old MinIO secret>

[garage]
type = s3
provider = Other
endpoint = http://<host>:3900
region = garage
access_key_id = <new Garage key>
secret_access_key = <new Garage secret>
```

Use the host's LAN address, not `localhost`, because rclone runs in a container.
Both endpoints are published on the host.

## 4. Dry run

With the app still running and MinIO still the source of truth:

```bash
docker run --rm -v /mnt/user/appdata/weight-tracker:/config \
  rclone/rclone:1.71.2 --config /config/rclone.conf \
  sync minio:weight-tracker-photos garage:weight-tracker-photos --dry-run -v
```

Read the output. Every object under `users/` should be listed for copy. If the
count looks wrong, stop and check the bucket name and credentials.

## 5. Real copy

Use `copy`, never `sync`, so a mistake never deletes anything:

```bash
docker run --rm -v /mnt/user/appdata/weight-tracker:/config \
  rclone/rclone:1.71.2 --config /config/rclone.conf \
  copy minio:weight-tracker-photos garage:weight-tracker-photos --progress
```

## 6. Verify before cutover

1. Compare checksums (one-way: every MinIO object must exist in Garage):

   ```bash
   docker run --rm -v /mnt/user/appdata/weight-tracker:/config \
     rclone/rclone:1.71.2 --config /config/rclone.conf \
     check minio:weight-tracker-photos garage:weight-tracker-photos --one-way
   ```

   It must report `0 differences found`. Also compare `rclone size` on both
   remotes.

2. Check that every database key exists in Garage:

   ```bash
   docker compose -f docker-compose.unraid.yml exec -T db \
     psql -U weight -d weight_tracker -Atc \
     'SELECT "s3Key" FROM photo ORDER BY 1' > /tmp/db-keys.txt

   docker run --rm -v /mnt/user/appdata/weight-tracker:/config \
     rclone/rclone:1.71.2 --config /config/rclone.conf \
     lsf garage:weight-tracker-photos --recursive --files-only | sort > /tmp/garage-keys.txt

   diff -u /tmp/db-keys.txt /tmp/garage-keys.txt
   ```

   If the database user is not `weight`, adjust `-U`. The `diff` must be empty.

3. Spot-check an old photo: sign a GET with the new Garage key, or simply
   continue with the cutover and open it in the app.

## 7. Cutover

1. Stop the app.
2. Run the copy once more to catch uploads written after step 5:

   ```bash
   docker run --rm -v /mnt/user/appdata/weight-tracker:/config \
     rclone/rclone:1.71.2 --config /config/rclone.conf \
     copy minio:weight-tracker-photos garage:weight-tracker-photos --progress
   ```

3. Update `.env`:
   - `S3_PUBLIC_URL=http://<host>:3900`
   - `S3_REGION=garage`
   - `S3_ACCESS_KEY` / `S3_SECRET_KEY` set to the Garage key/secret
   - add `GARAGE_RPC_SECRET` and `GARAGE_ADMIN_TOKEN`
   - keep `APPDATA`; Garage data lives in `${APPDATA}/garage`
4. Rebuild and start the stack. `S3_PUBLIC_URL` is baked into the image CSP:

   ```bash
   docker compose -f docker-compose.unraid.yml up -d --build
   ```

5. Open an existing photo and upload a new one. Check the app log for CORS or
   signature errors.

## 8. Rollback

Rollback is safe at any time before step 9, because the MinIO data was never
modified.

1. Stop the new stack.
2. Restore the old `.env` and the old compose file (MinIO on port `9000`).
3. Start the old stack again and open a photo.

Garage data can stay on disk; it is not used after rollback until you retry.

## 9. Cleanup (at least two weeks later)

Only after the new stack has run without problems for at least two weeks:

```bash
docker compose -p wt-old-minio -f docker-compose.minio-legacy.yml down
sudo rm -rf /mnt/user/appdata/weight-tracker/minio
rm /mnt/user/appdata/weight-tracker/rclone.conf
```

Keep the PostgreSQL dump and the MinIO tarball from step 1 until you are
comfortable deleting them as well. Garage has no versioning or object lock:
deleted photos are gone, so back up `${APPDATA}/garage/meta` and
`${APPDATA}/garage/data` (stop the container, or run
`garage meta snapshot` first) together with the nightly PostgreSQL dump.
