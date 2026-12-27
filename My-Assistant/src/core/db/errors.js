export const DB_ERROR_CODES = Object.freeze({
  UNSUPPORTED: "DB_UNSUPPORTED",
  OPEN_FAILED: "DB_OPEN_FAILED",
  BLOCKED: "DB_BLOCKED",
  VERSION_ERROR: "DB_VERSION_ERROR",
  TRANSACTION_FAILED: "DB_TRANSACTION_FAILED",
  TRANSACTION_ABORTED: "DB_TRANSACTION_ABORTED",
  STORE_NOT_FOUND: "DB_STORE_NOT_FOUND",
  INDEX_NOT_FOUND: "DB_INDEX_NOT_FOUND",
  APPEND_ONLY_VIOLATION: "DB_APPEND_ONLY_VIOLATION",
  INVALID_INPUT: "DB_INVALID_INPUT",
  MIGRATION_FAILED: "DB_MIGRATION_FAILED"
});

export class DatabaseError extends Error {
  constructor(code, message, details = null, cause = null) {
    super(message);
    this.name = "DatabaseError";
    this.code = code;
    this.details = details;
    if (cause) this.cause = cause;
  }
}
