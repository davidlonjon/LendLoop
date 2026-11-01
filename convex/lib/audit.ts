import type { Infer } from "convex/values";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import type { auditActionValidator } from "./model";

/**
 * Adds an entry to the audit log (RULE-019). The only code that writes the
 * log: entries are added here and never edited or deleted. Leave out actorId
 * when an operator acted from the command line.
 */
export async function recordAudit(
  ctx: MutationCtx,
  entry: {
    actorId?: Id<"users">;
    action: Infer<typeof auditActionValidator>;
    targetUserId: Id<"users">;
    toolId?: Id<"tools">;
  },
) {
  await ctx.db.insert("auditLog", entry);
}
