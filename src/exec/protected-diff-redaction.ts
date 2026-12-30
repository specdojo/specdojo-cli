import { redactSensitiveText, stripTerminalControlSequences } from "../shared/text.js";

const REDACTED = "[REDACTED]";

/**
 * Files whose purpose is to hold registry credentials or one person's local values. The known
 * credential forms do not cover every value here (`_auth`, `username`, an `env` entry), so the
 * values are hidden without looking at their form.
 */
function holdsPrivateValues(path: string): boolean {
  const name = path.slice(path.lastIndexOf("/") + 1);
  return name === ".npmrc" || /\.local\.|lefthook-local\./u.test(name);
}

const DIFF_HEADER =
  /^(?:diff --git |index |--- |\+\+\+ |(?:old|new|deleted file|new file) mode |Binary files |# )/u;

/**
 * Keeps the key of an ini line, and the value only when it is a boolean: `ignore-scripts=false` is
 * what a reader has to judge, and a boolean cannot be a credential.
 */
function maskNpmrcLine(line: string): string {
  if (line.trim() === "") return line;
  const separator = line.indexOf("=");
  if (separator < 0 || /^\s*[#;]/u.test(line)) return REDACTED;
  if (/^\s*(?:true|false)\s*$/u.test(line.slice(separator + 1))) return line;
  return `${line.slice(0, separator + 1)}${REDACTED}`;
}

function maskPrivateDiff(diff: string, maskLine: (line: string) => string): string {
  let inHunk = false;
  return diff
    .split("\n")
    .map((line) => {
      const hunk = /^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/u.exec(line);
      if (hunk) {
        inHunk = true;
        // Git repeats a content line after the range, so only the range is kept.
        return hunk[0];
      }
      if (!inHunk) return DIFF_HEADER.test(line) || line === "" ? line : REDACTED;
      if (line.startsWith("\\")) return line;
      return `${line.slice(0, 1)}${maskLine(line.slice(1))}`;
    })
    .join("\n");
}

/**
 * Hides credential values in the diff of one protected file before it is written to a record.
 * `redacted` tells the caller to say so, because the hidden diff can no longer be applied.
 */
export function redactProtectedDiff(
  path: string,
  diff: string,
): { text: string; redacted: boolean } {
  const masked = holdsPrivateValues(path)
    ? maskPrivateDiff(
        diff,
        path.endsWith(".npmrc") ? maskNpmrcLine : (line) => (line.trim() === "" ? line : REDACTED),
      )
    : diff;
  const safe = redactSensitiveText(masked);
  // Removing control codes alone would alter a diff that hides nothing and is meant to be applied.
  const text = safe === stripTerminalControlSequences(masked) ? masked : safe;
  // A range line can lose its trailing text without hiding a value; that diff still applies.
  return { text, redacted: text !== diff && text.includes(REDACTED) };
}
