import { STORE_NAMES, addRecord, getAll, getAllByIndex, getByIndex, getByKey } from "../../core/db/index.js";
const STORE = STORE_NAMES.LEDGER_TRANSACTIONS;
export const ledgerRepository = {
  getById(id, tx) { return tx ? tx.get(STORE, id) : getByKey(STORE, id); },
  getByFirstIndex(val, tx) { return tx ? tx.getAllByIndex(STORE, "by_accountId", val) : getAllByIndex(STORE, "by_accountId", val); },
  getBySecondIndex(val, tx) { return tx ? tx.getByIndex(STORE, "by_operationId", val) : getByIndex(STORE, "by_operationId", val); },
  getAll(tx) { return tx ? tx.getAll(STORE) : getAll(STORE); },
  add(record, tx) { return tx ? tx.add(STORE, record) : addRecord(STORE, record); },
};
