import type { TranslatedMessages } from "../../shared/messages.js";
import type { ja } from "./ja.js";

export const en = {
  "prompt.yesNo": "Answer yes or no: {answer}",

  "members.title": "{project} Human Member Roster",

  "catalog.title": "{project} Deliverables Catalog",
  "catalog.group": "Deliverables",
  "catalog.overview": "Manages the deliverables for {name}.",
} as const satisfies TranslatedMessages<typeof ja>;
