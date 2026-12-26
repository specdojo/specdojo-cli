import { readFileSync } from "node:fs";
import { KATA_DIRS, isRecord, parseGradeDocument, type GradeTarget } from "./core.js";
import type { GradeTranslator } from "./messages/index.js";
import { readGradeResultForDocument, type GradeResult } from "./result.js";
import { AUTHORING_STANDARD_DOCUMENT_TYPES, documentType } from "./targets.js";

/**
 * Warning for a named document whose `--target` looks wrong, or undefined (PJR-QW66). It compares
 * the target with the previous grade, then with the type of the document. The type decides in one
 * direction only: a guide, philosophy, standard or reference is never kata, while a document in a
 * kata directory may also be a deliverable of the catalog.
 */
export function gradeTargetWarning(opts: {
  /** Absolute path of the document. */
  file: string;
  /** Path shown in the warning. */
  path: string;
  target: GradeTarget;
  project: string;
  t: GradeTranslator;
}): string | undefined {
  const { file, path, target, t } = opts;
  const previous = previousResult(file, opts.project);
  if (previous && previous.target !== target) {
    return t("run.targetChanged", {
      path,
      previous: previous.target,
      gradedAt: previous.graded_at,
      target,
    });
  }
  if (target !== "kata") return undefined;
  const type = nonKataType(file, path);
  return type ? t("run.targetNotKata", { path, type }) : undefined;
}

/** The warning never stops a run: the later steps report a result that cannot be read. */
function previousResult(file: string, project: string): GradeResult | undefined {
  try {
    return readGradeResultForDocument({ documentPath: file, project });
  } catch {
    return undefined;
  }
}

function nonKataType(file: string, path: string): string | undefined {
  // A sample or template may carry the type of the document it shows.
  const directories = path.split("/").slice(0, -1);
  if (KATA_DIRS.some((directory) => directories.includes(directory))) return undefined;
  try {
    const { specdojo } = parseGradeDocument(readFileSync(file, "utf8"), path).data;
    const type = isRecord(specdojo) ? documentType(specdojo) : "";
    return AUTHORING_STANDARD_DOCUMENT_TYPES.has(type) ? type : undefined;
  } catch {
    return undefined;
  }
}
