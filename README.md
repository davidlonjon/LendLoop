# LendLoop

Borrow what you need. Lend what you don't.

LendLoop is a neighborhood tool-lending board. Neighbors list tools they are willing to lend, ask to borrow each other's tools for a date range, and receive notifications and overdue reminders sent by n8n workflows. It is built with Next.js (App Router), Clerk, Convex and n8n, as a take-home assignment.

> **Status:** the design and rules are written, and the app is not built yet. See [current state](docs/current-state.md).

## Where to look

- What it must do: [SPEC](SPEC.md)
- The rules it enforces, each with an example and, once built, its test: [rule index](docs/behaviors.md)
- How it fits together: [architecture](docs/architecture.md) and the [decision records](docs/decisions/README.md)
- The original brief: [sources](docs/sources/README.md)

## Setup

Arrives with the first working version. You will need Node 22.18 or later, Docker, and a free Clerk development app.

## Documentation checks

```bash
node scripts/check-docs.ts
```

This checks that links between the documents work and that the archived brief is unchanged. See [workflow](docs/workflow.md#verification).
