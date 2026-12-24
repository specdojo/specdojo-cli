import type { TranslatedMessages } from "../../shared/messages.js";
import type { ja } from "./ja.js";

export const en = {
  "grade.unresolvedPath": "cannot resolve the path of the grade subject",
  "grade.missingSubject": "the grade subject does not exist: {path}",
  "grade.dryRun": "not executed because this is a dry run",
} as const satisfies TranslatedMessages<typeof ja>;
