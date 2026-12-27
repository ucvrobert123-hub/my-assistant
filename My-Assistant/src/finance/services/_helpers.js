import { generateId } from "../../core/db/index.js";
import { auditRepository } from "../repositories/auditRepository.js";
import { operationRepository } from "../repositories/operationRepository.js";
import { FINANCE_ERROR_CODES, FinanceError } from "../domain/errors.js";

export function nowIso() { return new Date().toISOString(); }
export function todayIsoDate() { return nowIso().slice(0, 10); }
export function createId(prefix) { return generateId(prefix); }

export async function findIdempotentResult(idempotencyKey, tx) {
  if (!idempotencyKey) return null;
  const existing = await operationRepository.getBySecondIndex(idempotencyKey, tx);
  if (!existing) return null;
  return { operation: existing, idempotentReplay: true };
}

export async function recordAuditEntry({ tx, action, entityType, entityId, operationId = null, details = {} }) {
  const entry = {
    id: createId("aud"),
    action,
    entityType,
    entityId,
    operationId,
    details,
    createdAt: nowIso()
  };
  await auditRepository.add(entry, tx);
  return entry;
}

export function assertFound(entity, code, message, details = null) {
  if (!entity) throw new FinanceError(code, message, details);
  return entity;
}
