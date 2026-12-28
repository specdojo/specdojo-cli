import { existsSync, readFileSync } from "node:fs";
import { load } from "./yaml.js";
import { STANDARD_ROLES } from "./standard-roles.js";

/**
 * Shape of a Role code: an upper-case ASCII letter followed by one to seven upper-case ASCII
 * letters or digits (two to eight characters). The schemas that carry a Role code
 * (pm-roles, pm-members, agent-members, sch-common, dct, pm-review-viewpoints) use the same
 * pattern.
 */
export const ROLE_CODE_PATTERN = /^[A-Z][A-Z0-9]{1,7}$/;
export const ROLE_CODE_SHAPE_TEXT =
  "2 to 8 characters, upper-case ASCII letters and digits, starting with a letter";

export const STANDARD_ROLE_CODES: readonly string[] = STANDARD_ROLES.map(({ code }) => code);

export type ProjectRoleDefinition = { code: string; name?: string; project_note?: string };

export type ProjectRoles = {
  /** Role codes written in pm-roles.yaml, in file order. Empty when the file is absent. */
  declared: string[];
  /** Codes accepted as an owner or a member role: the standard codes plus the declared ones. */
  known: Set<string>;
  /** Problems in pm-roles.yaml, each with what is wrong and how to fix it. */
  errors: string[];
};

/** What is wrong with one Role code and how to fix it, or undefined when the code is valid. */
export function roleCodeProblem(code: unknown): string | undefined {
  if (typeof code !== "string" || code === "") return "code must be a non-empty string";
  if (ROLE_CODE_PATTERN.test(code)) return undefined;
  const upper = code.trim().toUpperCase();
  if (upper !== code && ROLE_CODE_PATTERN.test(upper)) {
    const standard = STANDARD_ROLE_CODES.includes(upper) ? ` (the standard role ${upper})` : "";
    return `Role code '${code}' must be upper case without spaces; write '${upper}'${standard}`;
  }
  return (
    `Role code '${code}' must be ${ROLE_CODE_SHAPE_TEXT} (for example SEC or DATA2); ` +
    `rename it and use the new code in owner and roles fields`
  );
}

/** Check the `roles` list of a parsed pm-roles.yaml. `source` prefixes every message. */
export function roleDefinitionProblems(doc: unknown, source: string): string[] {
  const roles = (doc as { roles?: unknown } | null | undefined)?.roles;
  if (!Array.isArray(roles)) return [`${source}: roles must be a list of { code, name }`];
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const [index, role] of roles.entries()) {
    const code = (role as { code?: unknown } | null | undefined)?.code;
    const problem = roleCodeProblem(code);
    if (problem) {
      errors.push(`${source}: roles[${index}]: ${problem}`);
      continue;
    }
    if (seen.has(code as string)) {
      errors.push(
        `${source}: roles[${index}]: Role code '${String(code)}' is defined more than once; ` +
          `keep one entry, or give the other role a different code`,
      );
    }
    seen.add(code as string);
  }
  return errors;
}

/**
 * Read the roles of a project. `rolesPath` is the absolute path of pm-roles.yaml. A project
 * without the file (or without `roles_path`) has the standard roles only and no error.
 */
export function loadProjectRoles(rolesPath: string | undefined): ProjectRoles {
  const known = new Set(STANDARD_ROLE_CODES);
  if (!rolesPath || !existsSync(rolesPath)) return { declared: [], known, errors: [] };
  let doc: unknown;
  try {
    doc = load(readFileSync(rolesPath, "utf8"));
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { declared: [], known, errors: [`${rolesPath}: invalid YAML: ${detail}`] };
  }
  const errors = roleDefinitionProblems(doc, rolesPath);
  const roles = (doc as { roles?: unknown } | null | undefined)?.roles;
  const declared = (Array.isArray(roles) ? roles : [])
    .map((role) => (role as { code?: unknown } | null | undefined)?.code)
    .filter((code): code is string => typeof code === "string" && ROLE_CODE_PATTERN.test(code));
  for (const code of declared) known.add(code);
  return { declared: [...new Set(declared)], known, errors };
}

/** Like loadProjectRoles, but stops with the problems of pm-roles.yaml. */
export function requireProjectRoles(rolesPath: string | undefined): ProjectRoles {
  const roles = loadProjectRoles(rolesPath);
  if (roles.errors.length > 0) {
    throw new Error(`Invalid role definition:\n${roles.errors.join("\n")}`);
  }
  return roles;
}

/**
 * Message for a Role code that is not known to the project: the accepted codes and the fix.
 * `where` names the place (for example "--owner value").
 */
export function unknownRoleMessage(where: string, code: string, roles: ProjectRoles): string {
  return (
    `Invalid ${where}: ${code}. Use one of: ${[...roles.known].join("|")}. ` +
    `To use another role, add it to the roles of pm-roles.yaml (roles_path).`
  );
}
