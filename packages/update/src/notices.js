// 上げる先の版のお知らせ（templates/notices/*.yaml）を読み、利用リポジトリに当てはまるかを決める。
//
// 当てはまるかの判定は、本体の src/notice/notice.ts と同じ宣言的な条件だけで行う。お知らせの形の
// 検査は本体の notice.schema.yaml（ajv）の代わりに、道具が流す段に要る範囲を手で確かめる。
// 文字列の段は、人が行う段（manual）として読む（後方互換）。

import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { load } from "js-yaml";
import { compareVersions } from "./version.js";

export const NOTICES_DIRECTORY = path.join("templates", "notices");
export const CONFIG_PATH = ".specdojo/specdojo.config.json";

const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/u;
const VERSION_PATTERN = /^[0-9]+\.[0-9]+\.[0-9]+$/u;
const CONFIG_KEY_PATTERN = /^[a-z_][a-z0-9_]*(\.[a-z_][a-z0-9_-]*)*$/u;
const CONDITION_KEYS = [
  "path_exists",
  "path_missing",
  "dir_has_files",
  "dir_has_direct_files",
  "files_match",
  "files_contain",
  "config_key_present",
  "config_key_missing",
];
const STEP_KINDS = ["run", "edit_config", "manual"];
const STEP_KEYS = ["when", "version", "description", ...STEP_KINDS];
const PHASE_VERSION = { before_install: "installed", after_install: "target" };

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** @param {unknown} value */
function isText(value) {
  return typeof value === "string" && value.trim() !== "";
}

/** @param {unknown} value */
function isTextList(value) {
  return Array.isArray(value) && value.length > 0 && value.every(isText);
}

/** @param {unknown} operation @returns {string | undefined} */
function configOperationProblem(operation) {
  if (!isRecord(operation) || Object.keys(operation).length !== 1) {
    return "must have exactly one of move, copy, delete, require_missing";
  }
  const [kind, value] = /** @type {[string, unknown]} */ (Object.entries(operation)[0]);
  /** @param {unknown} key */
  const isKey = (key) => typeof key === "string" && CONFIG_KEY_PATTERN.test(key);
  if (kind === "move" || kind === "copy") {
    if (!isRecord(value) || !isKey(value.from) || !isKey(value.to)) {
      return `${kind} needs config keys from and to`;
    }
    return undefined;
  }
  if (kind === "delete") return isKey(value) ? undefined : "delete needs a config key";
  if (kind === "require_missing") {
    if (!isRecord(value) || !isKey(value.key) || !isText(value.message)) {
      return "require_missing needs a config key and a message";
    }
    return undefined;
  }
  return `unknown operation ${kind}`;
}

/** @param {unknown} step @returns {string | undefined} */
function stepProblem(step) {
  if (isText(step)) return undefined;
  if (!isRecord(step)) return "must be a string or an object";
  const unknown = Object.keys(step).filter((key) => !STEP_KEYS.includes(key));
  if (unknown.length > 0) return `has unknown keys: ${unknown.join(", ")}`;
  if (step.when !== "before_install" && step.when !== "after_install") {
    return "when must be before_install or after_install";
  }
  const kinds = STEP_KINDS.filter((kind) => step[kind] !== undefined);
  if (kinds.length !== 1) return "must have exactly one of run, edit_config, manual";
  if (step.description !== undefined && !isText(step.description)) {
    return "description must be a non-empty string";
  }
  if (step.version !== undefined && step.version !== "installed" && step.version !== "target") {
    return "version must be installed or target";
  }
  if (step.version !== undefined && step.version !== PHASE_VERSION[step.when]) {
    return `a ${step.when} step runs with the ${PHASE_VERSION[step.when]} version`;
  }
  if (step.run !== undefined) {
    if (!isTextList(step.run)) return "run must be a non-empty list of arguments";
    if (step.version === undefined) return "a run step needs version";
  }
  if (step.edit_config !== undefined) {
    if (step.when !== "before_install") return "edit_config runs before_install";
    if (step.version !== undefined) return "edit_config has no version";
    if (!Array.isArray(step.edit_config) || step.edit_config.length === 0) {
      return "edit_config must be a non-empty list";
    }
    for (const [index, operation] of step.edit_config.entries()) {
      const problem = configOperationProblem(operation);
      if (problem) return `edit_config[${index}] ${problem}`;
    }
  }
  if (step.manual !== undefined && !isText(step.manual)) return "manual must be a string";
  return undefined;
}

/** @param {unknown} group @returns {string | undefined} */
function conditionGroupProblem(group) {
  if (!isRecord(group) || Object.keys(group).length !== 1) return "needs exactly one of all, any";
  const list = group.all ?? group.any;
  if (!Array.isArray(list) || list.length === 0) return "needs a non-empty all or any";
  for (const condition of list) {
    if (!isRecord(condition) || Object.keys(condition).length !== 1) {
      return "each condition has exactly one key";
    }
    const [key, value] = /** @type {[string, unknown]} */ (Object.entries(condition)[0]);
    if (!CONDITION_KEYS.includes(key)) return `unknown condition ${key}`;
    if (key === "files_contain") {
      if (
        !isRecord(value) ||
        Object.keys(value).some((name) => !["glob", "pattern"].includes(name)) ||
        !isText(value.glob) ||
        !isText(value.pattern)
      ) {
        return "files_contain needs glob and pattern";
      }
      if (/(^\/|^[A-Za-z]:|(^|\/)\.\.(\/|$))/u.test(value.glob))
        return "files_contain glob must be repository-relative";
      try {
        new RegExp(value.pattern, "u");
      } catch {
        return "files_contain pattern must be a JavaScript regular expression";
      }
    } else if (!isText(value)) return `${key} needs a value`;
  }
  return undefined;
}

/**
 * お知らせの形を確かめ、問題の一覧を返す。
 * @param {unknown} data
 * @returns {string[]}
 */
export function noticeProblems(data) {
  if (!isRecord(data)) return ["must be a mapping"];
  /** @type {string[]} */
  const problems = [];
  if (typeof data.id !== "string" || !ID_PATTERN.test(data.id)) problems.push("/id is invalid");
  if (!isText(data.title)) problems.push("/title is required");
  if (
    !isRecord(data.versions) ||
    typeof data.versions.min !== "string" ||
    !VERSION_PATTERN.test(data.versions.min) ||
    (data.versions.below !== undefined &&
      (typeof data.versions.below !== "string" || !VERSION_PATTERN.test(data.versions.below)))
  ) {
    problems.push("/versions is invalid");
  }
  if (data.before_update !== undefined && typeof data.before_update !== "boolean") {
    problems.push("/before_update must be a boolean");
  }
  const groupProblem = conditionGroupProblem(data.applies_when);
  if (groupProblem) problems.push(`/applies_when ${groupProblem}`);
  if (!isText(data.summary)) problems.push("/summary is required");
  if (!Array.isArray(data.steps) || data.steps.length === 0) {
    problems.push("/steps must be a non-empty list");
  } else {
    data.steps.forEach((step, index) => {
      const problem = stepProblem(step);
      if (problem) problems.push(`/steps/${index} ${problem}`);
    });
  }
  if (!isTextList(data.verification)) problems.push("/verification must be a non-empty list");
  return problems;
}

/**
 * 文字列の段を manual の段にする（後方互換）。`before_update` のお知らせは入れる前、ほかは入れた後。
 * @param {import("./notices.d.ts").RawNotice} notice
 * @returns {import("./notices.d.ts").NormalizedStep[]}
 */
export function normalizeSteps(notice) {
  return notice.steps.map((step) =>
    typeof step === "string"
      ? { when: notice.before_update ? "before_install" : "after_install", manual: step }
      : step,
  );
}

/**
 * パッケージのルートの templates/notices/*.yaml を読み、ID 順に返す。置き場が無ければ空。
 * @param {string} packageRoot
 * @returns {import("./notices.d.ts").Notice[]}
 */
export function loadNotices(packageRoot) {
  const directory = path.join(packageRoot, NOTICES_DIRECTORY);
  if (!existsSync(directory)) return [];
  const files = readdirSync(directory)
    .filter((name) => name.endsWith(".yaml"))
    .sort();
  /** @type {string[]} */
  const problems = [];
  /** @type {import("./notices.d.ts").Notice[]} */
  const notices = [];
  for (const file of files) {
    const filePath = path.join(directory, file);
    let data;
    try {
      data = load(readFileSync(filePath, "utf8"));
    } catch (error) {
      problems.push(`${filePath}: invalid YAML: ${/** @type {Error} */ (error).message}`);
      continue;
    }
    const found = noticeProblems(data);
    if (found.length > 0) {
      problems.push(...found.map((problem) => `${filePath}: ${problem}`));
      continue;
    }
    const raw = /** @type {import("./notices.d.ts").RawNotice} */ (data);
    if (`${raw.id}.yaml` !== file) {
      problems.push(`${filePath}: id "${raw.id}" must match the file name`);
      continue;
    }
    notices.push({ ...raw, steps: normalizeSteps(raw) });
  }
  if (problems.length > 0) {
    throw new Error(`Invalid migration notice definitions:\n  ${problems.join("\n  ")}`);
  }
  return notices;
}

/**
 * 版がお知らせの版の範囲に入るか。
 * @param {{ versions: { min: string; below?: string } }} notice
 * @param {string} version
 */
export function noticeVersionApplies(notice, version) {
  if (compareVersions(version, notice.versions.min) < 0) return false;
  return notice.versions.below === undefined || compareVersions(version, notice.versions.below) < 0;
}

/**
 * 利用リポジトリの設定を、検査せずに読む（外した設定のキーが残っていても読めるように）。
 * 無い・読めないときは undefined。
 * @param {string} repoRoot
 * @returns {Record<string, unknown> | undefined}
 */
export function readRawConfig(repoRoot) {
  const configPath = path.join(repoRoot, ...CONFIG_PATH.split("/"));
  if (!existsSync(configPath)) return undefined;
  try {
    const parsed = JSON.parse(readFileSync(configPath, "utf8"));
    return isRecord(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/**
 * 設定の project を ID 順に並べる。
 * @param {string} repoRoot
 * @param {Record<string, unknown> | undefined} config
 * @returns {import("./notices.d.ts").NoticeProject[]}
 */
export function configProjects(repoRoot, config) {
  if (!config || !isRecord(config.projects)) return [];
  const projects = config.projects;
  return Object.keys(projects)
    .sort()
    .filter((id) => isRecord(projects[id]))
    .map((id) => ({
      repoRoot,
      projectId: id,
      project: /** @type {Record<string, unknown>} */ (projects[id]),
    }));
}

/** @param {Record<string, unknown>} project @param {string} key */
function stringSetting(project, key) {
  const value = project[key];
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

/** @param {Record<string, unknown>} project @param {string} relPath */
function withBasePath(project, relPath) {
  const base = stringSetting(project, "base_path");
  return base ? path.posix.join(base, relPath) : relPath;
}

/** @param {import("./notices.d.ts").NoticeProject} project */
function placeholderValues(project) {
  const register = stringSetting(project.project, "project_register_path");
  return /** @type {Record<string, string | undefined>} */ ({
    project_id: project.projectId,
    base_path: stringSetting(project.project, "base_path") ?? ".",
    execution_path: withBasePath(
      project.project,
      stringSetting(project.project, "execution_path") ?? "execution",
    ),
    project_register_path: register ? withBasePath(project.project, register) : undefined,
  });
}

/**
 * `{project_id}` などを project の値に置き換える。値の無い置き換えがあれば undefined。
 * @param {string} text
 * @param {import("./notices.d.ts").NoticeProject} project
 */
export function expandNoticeText(text, project) {
  const values = placeholderValues(project);
  let unresolved = false;
  const expanded = text.replace(/\{([a-z_]+)\}/gu, (whole, key) => {
    if (!(key in values)) return whole;
    const value = values[key];
    if (value === undefined) {
      unresolved = true;
      return whole;
    }
    return value;
  });
  return unresolved ? undefined : expanded;
}

/** @param {string} template @param {import("./notices.d.ts").NoticeProject} project */
function resolveConditionPath(template, project) {
  const expanded = expandNoticeText(template, project);
  if (expanded === undefined) return undefined;
  const root = path.resolve(project.repoRoot);
  const resolved = path.resolve(root, expanded);
  const relative = path.relative(root, resolved);
  if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`Notice path is outside the repository: ${template} -> ${resolved}`);
  }
  return resolved;
}

/** @param {string} directory @returns {boolean} */
function hasRegularFile(directory) {
  if (!existsSync(directory) || !lstatSync(directory).isDirectory()) return false;
  // symlink は辿らない。配った定義の条件で、リポジトリの外を読みに行かないため。
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isFile()) return true;
    if (entry.isDirectory() && hasRegularFile(path.join(directory, entry.name))) return true;
  }
  return false;
}

/** @param {string} directory */
function hasDirectRegularFile(directory) {
  if (!existsSync(directory) || !lstatSync(directory).isDirectory()) return false;
  return readdirSync(directory, { withFileTypes: true }).some((entry) => entry.isFile());
}

/** @param {string} segment */
function globSegmentPattern(segment) {
  let source = "";
  for (let index = 0; index < segment.length; index += 1) {
    const char = segment[index] ?? "";
    if (char === "*") source += "[^/]*";
    else if (char === "?") source += "[^/]";
    else if (char === "[") {
      const end = segment.indexOf("]", index + 2);
      if (end < 0) {
        source += "\\[";
        continue;
      }
      const body = segment.slice(index + 1, end);
      const negated = body.startsWith("!");
      const members = (negated ? body.slice(1) : body).replace(/[\\\]^]/gu, "\\$&");
      source += `[${negated ? "^" : ""}${members}]`;
      index = end;
    } else source += char.replace(/[.+^${}()|\\\]]/gu, "\\$&");
  }
  return new RegExp(`^${source}$`, "u");
}

/** @param {string} directory @param {readonly string[]} segments @returns {boolean} */
function hasMatchingFile(directory, segments) {
  if (segments.length === 0) return false;
  if (!existsSync(directory) || !lstatSync(directory).isDirectory()) return false;
  const [head = "", ...rest] = segments;
  const entries = readdirSync(directory, { withFileTypes: true });
  if (head === "**") {
    if (hasMatchingFile(directory, rest)) return true;
    return entries.some(
      (entry) => entry.isDirectory() && hasMatchingFile(path.join(directory, entry.name), segments),
    );
  }
  const pattern = globSegmentPattern(head);
  return entries.some((entry) => {
    if (!pattern.test(entry.name)) return false;
    if (rest.length === 0) return entry.isFile();
    return entry.isDirectory() && hasMatchingFile(path.join(directory, entry.name), rest);
  });
}

/** @param {string} template */
function splitGlob(template) {
  const parts = template.split("/");
  const first = parts.findIndex((part) => /[*?[]/u.test(part));
  if (first < 0) return { base: parts.slice(0, -1).join("/") || ".", segments: parts.slice(-1) };
  return { base: parts.slice(0, first).join("/") || ".", segments: parts.slice(first) };
}

/**
 * 設定の `.` 区切りのキーの値。無ければ undefined。
 * @param {unknown} object
 * @param {string} key
 * @returns {unknown}
 */
export function getConfigValue(object, key) {
  let current = object;
  for (const part of key.split(".")) {
    if (!isRecord(current)) return undefined;
    current = current[part];
  }
  return current;
}

/** 内容を読む条件は repository root から辿り、秘密や symlink を除外する。 */
/** @param {string} directory @param {readonly string[]} segments @param {RegExp} pattern @returns {boolean} */
function matchingContent(directory, segments, pattern) {
  if (!segments.length || !existsSync(directory) || !lstatSync(directory).isDirectory())
    return false;
  const [head = "", ...rest] = segments;
  if (head === "**" && matchingContent(directory, rest, pattern)) return true;
  const matcher = head === "**" ? undefined : globSegmentPattern(head);
  return readdirSync(directory, { withFileTypes: true }).some((entry) => {
    if (
      [".git", "node_modules", "secrets"].includes(entry.name) ||
      entry.name === ".env" ||
      entry.name.startsWith(".env.")
    )
      return false;
    if (matcher && !matcher.test(entry.name)) return false;
    const target = path.join(directory, entry.name);
    if (entry.isDirectory())
      return matchingContent(target, head === "**" ? segments : rest, pattern);
    return rest.length === 0 && entry.isFile() && pattern.test(readFileSync(target, "utf8"));
  });
}

/**
 * @param {import("./notices.d.ts").NoticeCondition} condition
 * @param {import("./notices.d.ts").NoticeProject} project
 */
export function evaluateCondition(condition, project) {
  if (condition.config_key_present !== undefined) {
    return getConfigValue(project.project, condition.config_key_present) !== undefined;
  }
  if (condition.config_key_missing !== undefined) {
    return getConfigValue(project.project, condition.config_key_missing) === undefined;
  }
  if (condition.files_contain !== undefined) {
    const expanded = expandNoticeText(condition.files_contain.glob, project);
    if (expanded === undefined) return false;
    resolveConditionPath(expanded, project);
    const segments = expanded.split("/").filter((part) => part && part !== ".");
    return matchingContent(
      path.resolve(project.repoRoot),
      segments,
      new RegExp(condition.files_contain.pattern, "u"),
    );
  }
  if (condition.files_match !== undefined) {
    const { base, segments } = splitGlob(condition.files_match);
    const directory = resolveConditionPath(base, project);
    return directory !== undefined && hasMatchingFile(directory, segments);
  }
  const template =
    condition.path_exists ??
    condition.path_missing ??
    condition.dir_has_files ??
    condition.dir_has_direct_files;
  if (template === undefined) return false;
  const target = resolveConditionPath(template, project);
  if (target === undefined) return false;
  if (condition.path_exists !== undefined) return existsSync(target);
  if (condition.path_missing !== undefined) return !existsSync(target);
  if (condition.dir_has_direct_files !== undefined) return hasDirectRegularFile(target);
  return hasRegularFile(target);
}

/**
 * @param {import("./notices.d.ts").Notice} notice
 * @param {import("./notices.d.ts").NoticeProject} project
 */
export function noticeConditionsApply(notice, project) {
  const group = notice.applies_when;
  if (group.all) return group.all.every((condition) => evaluateCondition(condition, project));
  if (group.any) return group.any.some((condition) => evaluateCondition(condition, project));
  return false;
}
