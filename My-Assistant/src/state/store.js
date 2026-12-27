import { addRecord, listRecords, getSetting, putSetting } from "../db/indexedDb.js";

export const financeRepo = {
  add: (entry) => addRecord("finance", entry),
  list: () => listRecords("finance"),
};

export const healthRepo = {
  add: (entry) => addRecord("health", entry),
  list: () => listRecords("health"),
};

export const settingsRepo = {
  get: (key, fallback) => getSetting(key, fallback),
  set: (key, value) => putSetting(key, value),
};
