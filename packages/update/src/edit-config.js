// お知らせの `edit_config` の段（PJR-370Y）。`.specdojo/specdojo.config.json` の project の設定の
// キーを付け替える。許す操作は次の 4 つに限る（任意の値を書き込む操作は持たない）。
//
// - move: { from, to }  from の値を to へ移す。from が無ければ何もしない。
// - copy: { from, to }  from の値を to へ写す。from が無ければ何もしない。
// - delete: key         key を消す。無ければ何もしない。
// - require_missing: { key, message }  key があれば、message を示して書き換えをやめる。
//
// move・copy は、to に違う値が既にあれば止まる（上書きしない）。同じ値なら何もしない。
// to の途中の object は作る。操作はすべて写しの上で順に当て、どれかが止まれば何も書かない。

import { CONFIG_PATH, getConfigValue } from "./notices.js";

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 書き換えをやめたこと。どの操作で止まったかを持つ。 */
export class ConfigEditError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message);
    this.name = "ConfigEditError";
  }
}

/** @param {Record<string, unknown>} root @param {string} key @param {unknown} value */
function setValue(root, key, value) {
  const parts = key.split(".");
  /** @type {Record<string, unknown>} */
  let current = root;
  for (const part of parts.slice(0, -1)) {
    const next = current[part];
    if (next === undefined) {
      /** @type {Record<string, unknown>} */
      const created = {};
      current[part] = created;
      current = created;
      continue;
    }
    if (!isRecord(next)) throw new ConfigEditError(`${key}: ${part} is not an object`);
    current = next;
  }
  current[/** @type {string} */ (parts.at(-1))] = value;
}

/** @param {Record<string, unknown>} root @param {string} key */
function deleteValue(root, key) {
  const parts = key.split(".");
  const parent = parts.length === 1 ? root : getConfigValue(root, parts.slice(0, -1).join("."));
  if (isRecord(parent)) delete parent[/** @type {string} */ (parts.at(-1))];
}

/**
 * @param {Record<string, unknown>} project
 * @param {{ from: string; to: string }} pair
 * @param {boolean} removeSource
 */
function transfer(project, pair, removeSource) {
  const value = getConfigValue(project, pair.from);
  if (value === undefined) return;
  const existing = getConfigValue(project, pair.to);
  if (existing !== undefined && JSON.stringify(existing) !== JSON.stringify(value)) {
    throw new ConfigEditError(
      `${pair.to} already has a different value (${JSON.stringify(existing)}); ${pair.from} is ${JSON.stringify(value)}`,
    );
  }
  setValue(project, pair.to, structuredClone(value));
  if (removeSource) deleteValue(project, pair.from);
}

/**
 * 設定全体（JSON の object）の `projects.<projectId>` に操作を当てた写しを返す。元は変えない。
 * @param {Record<string, unknown>} config
 * @param {string} projectId
 * @param {readonly import("./notices.d.ts").ConfigOperation[]} operations
 * @returns {Record<string, unknown>}
 */
export function applyConfigEdits(config, projectId, operations) {
  const next = structuredClone(config);
  const projects = next.projects;
  const project = isRecord(projects) ? projects[projectId] : undefined;
  if (!isRecord(project)) {
    throw new ConfigEditError(`projects.${projectId} is not in ${CONFIG_PATH}`);
  }
  for (const operation of operations) {
    const at = `projects.${projectId}`;
    try {
      if ("require_missing" in operation) {
        if (getConfigValue(project, operation.require_missing.key) !== undefined) {
          throw new ConfigEditError(
            `${operation.require_missing.key} is present. ${operation.require_missing.message}`,
          );
        }
      } else if ("move" in operation) transfer(project, operation.move, true);
      else if ("copy" in operation) transfer(project, operation.copy, false);
      else if ("delete" in operation) deleteValue(project, operation.delete);
    } catch (error) {
      if (error instanceof ConfigEditError) {
        throw new ConfigEditError(`${at}.${error.message}`);
      }
      throw error;
    }
  }
  return next;
}

/**
 * 操作を、計画に示す短い文にする。
 * @param {import("./notices.d.ts").ConfigOperation} operation
 */
export function describeConfigOperation(operation) {
  if ("move" in operation) return `move ${operation.move.from} -> ${operation.move.to}`;
  if ("copy" in operation) return `copy ${operation.copy.from} -> ${operation.copy.to}`;
  if ("delete" in operation) return `delete ${operation.delete}`;
  return `stop if ${operation.require_missing.key} is present`;
}

/**
 * 書き換えた設定を、元の字下げ（2 つの空白）と末尾の改行で文字列にする。
 * @param {Record<string, unknown>} config
 */
export function serializeConfig(config) {
  return `${JSON.stringify(config, null, 2)}\n`;
}
