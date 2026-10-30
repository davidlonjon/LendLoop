# Decision 0002: Notifications are emails to a local inbox

Status: accepted (owner, 2026-10-30)
Date: 2026-10-30

## Context and evidence

The brief accepts email, Slack, Discord or a logged mock notification. The notification must reach "the relevant user" using only the fields it needs.

## Alternatives

- **Email to Mailpit:** n8n sends real emails over SMTP to Mailpit, a local inbox with a web page. Reviewers see the actual messages, with no outside account.
- **Discord webhook:** needs a Discord server. A shared channel isn't a message to one user, and posting borrowers' details there works against data minimization.
- **Logged mock:** the simplest option, but the least convincing to show.

## Decision

n8n sends emails through SMTP to Mailpit, which runs in docker-compose. Its inbox is at `localhost:8025`.

## Consequences

- The SMTP settings live in an n8n credential. Moving to production means pointing that credential at a real email provider.
- Each email goes to one recipient, matching [RULE-014](../rules.md#rule-014).
