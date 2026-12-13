# Render bandwidth fix

## Root cause

`processDiscordQueue()` is scheduled every 60 seconds. Previously it called
`writeDb(db)` even when the Discord queue was empty. Every call uploaded both
the complete `forbes_db` document and the complete `forbes_members` batch to
Supabase.

Over 13 days this produced 18,720 idle cycles. The observed 14.54 GiB equals
about 0.795 MiB per cycle, which matches a full database plus roster upload.

An additional bug used `discordQueue.map(clean)` even though `clean` did not
exist. The error handler then returned the original unstripped database, so
heavy Discord payloads and attachment metadata could remain in every snapshot.

## Changes

- Empty Discord queue polls no longer write the database.
- Supabase database and member writes are skipped when their content did not
  change.
- Member `updated_at` metadata no longer causes a full roster upload.
- Failed Discord sends use exponential backoff and stop automatically after
  five attempts; manual retry remains available.
- Public roster requests are cached and concurrent requests share one Discord
  fetch.
- Read-only API routes persist only actual backfills or cleanup changes.
- Queue data is stripped with the correct function before persistence.
- `/api/system/network-metrics` exposes counters for verifying the result.

No user-facing bot feature or endpoint was removed.

## Verification after deployment

Open `/api/system/network-metrics` while authenticated. During idle periods,
`fullDbWrites` and `memberBatchWrites` should remain stable. The `*Skipped`
counters may increase without producing outbound Supabase traffic.
