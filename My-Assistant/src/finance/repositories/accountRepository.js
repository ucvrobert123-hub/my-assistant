import { STORE_NAMES, addRecord, getAll, getAllByIndex, getByKey, updateRecord } from "../../core/db/index.js";
const STORE = STORE_NAMES.ACCOUNTS;
export const accountRepository = {
  getById(id, tx) { return tx ? tx.get(STORE, id) : getByKey(STORE, id); },
  getByCurrency(currency, tx) { return tx ? tx.getAllByIndex(STORE, "by_currency", currency) : getAllByIndex(STORE, "by_currency", currency); },
  getByStatus(status, tx) { return tx ? tx.getAllByIndex(STORE, "by_status", status) : getAllByIndex(STORE, "by_status", status); },
  getAll(tx) { return tx ? tx.getAll(STORE) : getAll(STORE); },
  add(account, tx) { return tx ? tx.add(STORE, account) : addRecord(STORE, account); },
  update(account, tx) { return tx ? tx.update(STORE, account) : updateRecord(STORE, account); }
};
