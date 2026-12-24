import type { CatalogRenderText } from "../shared/catalog-render.js";
import type { DocsTranslator } from "./messages/index.js";

/** 成果物カタログの表と完了条件の固定の文。テンプレートの表示ページと catalog build が使う。 */
export function catalogRenderText(t: DocsTranslator): CatalogRenderText {
  return {
    instanceIdPattern: t("catalog.instanceIdPattern"),
    name: t("catalog.deliverableName"),
    kind: t("column.kind"),
    basis: t("column.basis"),
    overview: t("column.overview"),
    location: (path) => t("catalog.location", { path }),
    doneCriteriaOf: (deliverable) => t("catalog.doneCriteriaOf", { deliverable }),
  };
}
