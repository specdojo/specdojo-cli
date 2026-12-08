import path from "node:path";
import { pathToFileURL } from "node:url";

let fallbackParentUrl;

export function initialize(data) {
  if (data?.root) fallbackParentUrl = pathToFileURL(path.join(data.root, "package.json")).href;
}

export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    const isBare = !/^(\.{0,2}\/|[a-z][a-z0-9+.-]*:)/iu.test(specifier);
    if (!fallbackParentUrl || !isBare || error?.code !== "ERR_MODULE_NOT_FOUND") throw error;
    return nextResolve(specifier, { ...context, parentURL: fallbackParentUrl });
  }
}
