import { STORE_NAMES, runTransaction } from "../../core/db/index.js";
import { createId, nowIso, recordAuditEntry } from "./_helpers.js";

export const transactionService = {
  serviceName: "transactionService",
  async listStoresSummary() {
    return runTransaction([STORE_NAMES.META, STORE_NAMES.AUDIT_LOG], "readonly", async (tx) => {
      const meta = await tx.getAll(STORE_NAMES.META);
      return { metaCount: meta.length, checkedAt: nowIso() };
    });
  },
  async appendAudit(action, entityType, entityId, details = {}) {
    return runTransaction([STORE_NAMES.AUDIT_LOG], "readwrite", async (tx) => {
      return recordAuditEntry({ tx, action, entityType, entityId, operationId: createId("op"), details });
    });
  }
};
