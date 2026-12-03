<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Architecture
- Provider identity fields are server-owned and all credentialed Pipedrive requests validate HTTPS destinations; use manual redirects and reject every redirect response (Worker-compatible). Refresh uses a database lease. Why: prevent credential exfiltration and cross-isolate refresh races.
- Member writes and seat checks use locked database operations with durable audit rows; account operations reconcile outside that transaction. Why: Auth and database changes cannot share one transaction.
- Account-bound browser caches clear on identity change; commercial datasets are disabled in administrative views. Why: prevent stale cross-account data and unnecessary CRM reads.
- Full datasets omit only null custom fields, retaining missing-as-null semantics and the verified Response transport. Why: compact payloads without truncating deals or exceeding RPC string output limits.
- Matrices index cells and page rows/columns; exports retain the complete aggregation. Why: bound rendering without changing unique totals.
- Platform admins select active client dashboards through user preferences and additive SELECT-only RLS policies; keep client roles nullable without artificial memberships. Why: grant cross-client panel reading without expanding management rights or exposing others' private reports.
- Pipedrive is the source of truth: deals/stages/users/fields are read live via `src/lib/pipedrive.functions.ts`, never replicated into the database. Why: spec forbids a second CRM.
- Pipedrive OAuth tokens live only in `pipedrive_tokens` (no client grants), AES-GCM encrypted with TOKEN_ENCRYPTION_KEY. Why: tokens must never reach the browser.
- Metrics are pure functions in `src/lib/metrics.ts` (tested), computed client-side over the fetched dataset so filters don't trigger new API calls. Why: respect Pipedrive rate limits.
- Metric definitions and aggregation live in `src/lib/semantic-metrics.ts`, reused by existing KPI/group adapters; undefined denominators return null and IDs/options are deduplicated. Why: keep identical measures consistent across views without inventing missing data.
- Org isolation is enforced by RLS via `is_org_member`/`org_role_of`; platform admin role lives in `user_roles`.
- The shared dataset provider computes filtered records once and resets connection-specific state through a scope key; explicit null means all pipelines, preventing implicit fallback.
- Creation presets remove only creation bounds; applyFilters preserves the acquisition base and semanticMetrics applies won-date bounds only to wins, revenue, ticket and sales duration, including conversion numerators. Pass filters through every aggregation adapter. Why: gain dates must not turn leads into wins or force 100% conversion.
- Pipedrive reads use a bounded 60-second isolate-local cache after RLS authorization, with concurrent deduplication; do not persist CRM rows in the database.
- Full deal and activity reads use ten update-time ranges with unbounded ends and independent cursors, capped at ten requests per read; publish only after all ranges complete. Why: parallelize complete history within the user's requested bound.
- Connection mapping reads authorized metadata only, not deals. Why: configuring stages and fields must not wait for CRM history.
- Current stage occupancy is distinct from historical funnel conversion; only timestamped transition evidence may drive historical stage metrics.
- Full datasets use authenticated JSON Response server functions to avoid serialization ceilings without truncation.
- Invitations store hashed one-use tokens and verify confirmed recipient email atomically; membership roles never come from user metadata.
- Prospective webhooks require connection-bound HMAC-derived Basic authentication and matching provider host/webhook ID; store only event evidence, not CRM replicas.
- Configurable reports use a shared browser-safe aggregation engine with ID-based dimensions; matrices recompute unique totals and export raw values. Why: avoid homonym collisions, overlapping group totals, and inconsistent ratios.
- Saved reports store validated configurations only, scoped to organization/connection with RLS; only authors edit, and only managers/owners share. Why: support personal dashboards without storing CRM data or widening operational access.
- Spreadsheet exports dynamically load the workbook library in the browser. Why: keep heavy export dependencies out of initial rendering and server execution.
- Individual activities are fetched on demand with a separate authorized short cache; overdue compares due date to the read date and completion is never classified as contact. Why: keep core dashboards fast and avoid fabricated contact evidence.
- Funil das CRCs: stage-change dates come from Pipedrive stage_change_time (last change only); funnel math lives in src/lib/crc-funnel.ts. Why: no full stage history without events.
- Multi-tenant admin: organizations are the clients (tenants); platform super admin = `user_roles.admin`; client roles map owner=Admin do cliente, manager=Gerente, operator=Usuário. Why: reuse existing tenant tables instead of duplicating.
- Public signup is disabled; accounts are created only server-side (`tenant-admin.server.ts`) with a one-use recovery link shown for copying (no email domain). Why: only admins grant access.
- `is_org_member`/`org_role_of` require active membership and active organization, so blocking a client or disabling a user closes RLS access; accounts with no active membership are banned. Why: blocked users must not keep using the app.
- Membership changes go only through audited server functions (`admin_audit_logs`); there is no direct client write policy on organization_members. Why: prevent tenant/role self-escalation.
- Last full dataset per user+connection in IndexedDB (`dataset-store.ts`, 7 days), purged on identity change; parallel reads stay at 10. Why: instant reopen, Pipedrive burst limits.
- No device cache: read this month first, then full data sequentially. Why: fast first screen without sharing request limits.
- Calendar dates shown or filtered use `localDay` (browser local calendar), never `toISOString().slice(0,10)`. Why: UTC shifts the day after 21h in São Paulo.
- Deleting a client deletes the organization first and only then re-syncs account bans. Why: a failed deletion must not leave a client without users.
