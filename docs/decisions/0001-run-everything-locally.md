# Decision 0001: Run everything locally

Status: accepted (owner, 2026-10-30; no hosted demo, 2026-11-04)
Date: 2026-10-30

## Context and evidence

Convex has to call n8n's webhook, and n8n has to call Convex's HTTP endpoints. A Convex deployment in Convex's cloud cannot reach an n8n running on the developer's machine at `localhost`. For the same reason, Clerk's webhooks cannot reach a Convex running locally. Reviewers need a setup they can start without much effort.

## Alternatives

- **Everything local:** Convex's local deployment runs on the developer's machine, with n8n and Mailpit in docker-compose. All parts can reach each other with no public address.
- **Convex cloud plus a tunnel:** a tunnel (e.g. Cloudflare Tunnel) gives the local n8n a public address. That's one more moving part for every reviewer.
- **Hosted demo:** Vercel, Convex cloud and a public n8n. Reviewers can click around without installing anything, but it means more accounts, possibly some cost, and it must stay up for weeks.

## Decision

Everything runs locally. A hosted demo may be added once the local version works.

On 2026-11-04, with the local version done, the owner chose not to add one, since the brief doesn't ask for it.

## Consequences

- Reviewers need Node, Docker and their own free Clerk development app.
- User records are created on a user's first signed-in visit rather than by a Clerk webhook.
- Networking between the local Convex and n8n in Docker had to be checked early. It was, in step 1 ([architecture](../architecture.md#networking-between-convex-and-n8n-verified-2026-10-30)).
