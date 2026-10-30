#!/bin/sh
# Entry point of the n8n container (docker-compose.yml). Imports LendLoop's
# credentials, built from environment variables, and its workflows, from
# n8n/workflows, then starts n8n. It runs on every start, so the workflows in
# the repository replace any edits made in the n8n editor.
set -eu

credentials="$(mktemp)"
trap 'rm -f "$credentials"' EXIT

# The secrets go into n8n's encrypted credential store, never into a workflow.
node -e '
const env = process.env;
console.log(JSON.stringify([
  { id: "llConvexToN8nKey", name: "LendLoop: Convex to n8n signing", type: "crypto",
    data: { hmacSecret: env.CONVEX_TO_N8N_SECRET } },
  { id: "llN8nToConvexKey", name: "LendLoop: n8n to Convex signing", type: "crypto",
    data: { hmacSecret: env.N8N_TO_CONVEX_SECRET } },
  { id: "llMailpitSmtp001", name: "LendLoop: Mailpit SMTP", type: "smtp",
    data: { host: "mailpit", port: 1025, secure: false, disableStartTls: true, user: "", password: "" } },
]));
' > "$credentials"

n8n import:credentials --input="$credentials"
rm -f "$credentials"
# Import can't replace a published workflow, so unpublish everything first
# (nothing to do on the first start). Importing leaves workflows unpublished.
n8n unpublish:workflow --all
n8n import:workflow --separate --input=/lendloop/workflows
# Publishing activates them. n8n runs an error workflow only if it is
# published too.
n8n publish:workflow --id=llRequestNotify1
n8n publish:workflow --id=llOverdueRemind1
n8n publish:workflow --id=llErrorHandler01

# n8n itself doesn't need the secrets as environment variables any more.
unset CONVEX_TO_N8N_SECRET N8N_TO_CONVEX_SECRET
trap - EXIT
exec n8n start
