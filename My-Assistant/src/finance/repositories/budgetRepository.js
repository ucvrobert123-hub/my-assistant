import { STORE_NAMES, addRecord, getAll, getAllByIndex, getByIndex, getByKey, updateRecord } from "../../core/db/index.js";
const STORE = STORE_NAMES.BUDGETS;
export const budgetRepository = {
  getById(id, tx) { return tx ? tx.get(STORE, id) : getByKey(STORE, id); },
  getByFirstIndex(val, tx) { return tx ? tx.getAllByIndex(STORE, "by_period", val) : getAllByIndex(STORE, "by_period", val); },
  getBySecondIndex(val, tx) { return tx ? tx.getByIndex(STORE, "by_categoryId", val) : getByIndex(STORE, "by_categoryId", val); },
  getAll(tx) { return tx ? tx.getAll(STORE) : getAll(STORE); },
  add(record, tx) { return tx ? tx.add(STORE, record) : addRecord(STORE, record); },
  update(record, tx) { return tx ? tx.update(STORE, record) : updateRecord(STORE, record); },
};
