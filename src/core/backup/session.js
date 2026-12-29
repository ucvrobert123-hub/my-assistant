// The local-backup password stays in memory for this tab only. It is never written to storage.
let password = "";

export const rememberBackupPassword = (value) => { password = String(value || ""); };
export const recallBackupPassword = () => password;
export const forgetBackupPassword = () => { password = ""; };
