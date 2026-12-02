# Cloudflare campaign backup

Use a private R2 Standard bucket called `owlbear-campaign-backups`. Leave public access disabled and let this Worker manage objects in the bucket. Keep the bucket dedicated to this Worker. Its SQLite Durable Object tracks the latest revision, history, and quota reservations. The first authorized upload pairs the Worker with the Owlbear room.

With Wrangler installed and authenticated to the Cloudflare account, run from the repository root:

```sh
npx wrangler deploy --config cloudflare-backup/wrangler.jsonc
npx wrangler secret put BACKUP_TOKEN --config cloudflare-backup/wrangler.jsonc
```

Create a random backup access key, for example with `openssl rand -hex 32`. Enter it at the secret prompt and store a copy in a password manager. Keep it out of the Wrangler config, source, and room metadata. Never use a Cloudflare account token as the backup key. The Worker checks the access key on reads and writes, and browser requests are allowed from the configured Overhead Chat origin. Rotate the Worker secret if you need to revoke old access keys.

Check the Worker’s `/health` endpoint for `configured: true`. Enter the Worker’s HTTPS `workers.dev` URL and the same backup access key in **GM Assign → Data → Cloud backup**. An authenticated room lookup lets you check credentials before the first snapshot. Writes and reads are scoped to one room per Worker.

The Worker makes one R2 write per changed section and stores the latest revision in the ledger. It reserves space before writing and caps its own R2 writes at 10,000 over a rolling 31-day window and stored objects at 2 GB, including retained history and pending writes. It keeps the latest version of each section plus 30 days of history. Account usage from other Cloudflare apps is shared with R2’s free tier and sits outside the Worker’s quota.

Run `node --test tests/cloud-backup.test.mjs` from the repository root to exercise the Worker protocol against a local SQLite ledger and an in-memory R2 bucket.

## Optional Discord relay

The Host tab uses the existing backup key to manage this Worker’s relay settings. The Worker stores the webhook in its private Durable Object. The room receives a separate, rate-limited relay key for posting general chat only. Backup routes continue to require the backup key. During normal GM hosting, the direct Discord integration remains responsible for mirroring. The Worker checks the active GM heartbeat before accepting relay messages and deduplicates message IDs.
