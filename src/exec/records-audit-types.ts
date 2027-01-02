export type AuditViolationKind =
  /** An event known to Git was changed or removed. */
  | "event-rewritten"
  | "event-deleted"
  /** An event lacks a required field, or its file cannot be read. */
  | "event-invalid"
  /** The events of an item do not follow each other. */
  | "event-chain"
  | "ticket-deleted"
  | "ticket-unreadable"
  /** A field of a ticket has a value that no event records. */
  | "change-unrecorded"
  /** A run exists, but the task has no event that starts or ends it. */
  | "run-event-missing";

export type AuditViolation = {
  kind: AuditViolationKind;
  /** Register item ID or task ID. */
  id: string;
  /** Repository-relative path. */
  file: string;
  detail: string;
  /** Commit that holds the compared content, when it is not the base commit. */
  commit?: string;
};

/** Changes since the base, and how many of them have no event or an incomplete one. */
export type AuditCount = { changes: number; missing: number };

export type AuditPart = { violations: AuditViolation[]; count: AuditCount };
