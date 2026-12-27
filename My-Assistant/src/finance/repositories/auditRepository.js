import { STORE_NAMES, addRecord, getAll, getAllByIndex, getByKey } from "../../core/db/index.js";
const STORE = STORE_NAMES.AUDIT_LOG;
export const auditRepository = {
  getById(id, tx) { return tx ? tx.get(STORE, id) : getByKey(STORE, id); },
  getByOperationId(operationId, tx) { return tx ? tx.getAllByIndex(STORE, "by_operationId", operationId) : getAllByIndex(STORE, "by_operationId", operationId); },
  getByEntity(entityType, entityId, tx) { return tx ? tx.getAllByIndex(STORE, "by_entity", [entityType, entityId]) : getAllByIndex(STORE, "by_entity", [entityType, entityId]); },
  getAll(tx) { return tx ? tx.getAll(STORE) : getAll(STORE); },
  add(entry, tx) { return tx ? tx.add(STORE, entry) : addRecord(STORE, entry); }
};
