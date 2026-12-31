// project を 1 つ始めるときの設定の値と、最初に置くファイル（ロール定義・人の名簿・登録簿の表示）。
// `init`・`config init` と `project add`・`project prepare` が同じ値を使うため、ここにまとめる。
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { resolveRegisterDateTimeZone } from "../register/date.js";
import { generateDerivedViewFiles, type RegisterPaths } from "../register/register.js";
import { loadKnownRoles } from "../schedule/strategy-generate-scope.js";
import { sharedTranslator } from "../shared/messages/index.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { rewriteSchemaModeline, schemaModelineRef } from "../shared/schema-modeline.js";
import type { SpecDojoConfig, SpecDojoProjectConfig } from "../shared/specdojo-config.js";
import {
  getProjectExecutionPath,
  getProjectRegisterPath,
} from "../shared/specdojo-project-paths.js";
import { STANDARD_ROLES } from "../shared/standard-roles.js";
import { dump } from "../shared/yaml.js";
import type { InitTranslator } from "./messages/index.js";

export type ProjectFileAnswers = {
  projectId: string;
  projectName: string;
  nickname: string;
  displayName: string;
};

export type ProjectEntryOptions = {
  integrationBranch?: string;
  register: boolean;
  catalog: boolean;
  exec: boolean;
  worktreeBase: string;
  timeZone: string | undefined;
};

/** 新しい project の設定。登録簿などの置き場の既定は、どのコマンドで足しても同じにする。 */
export function defaultProjectEntry(
  projectId: string,
  options: ProjectEntryOptions,
): SpecDojoProjectConfig {
  return {
    base_path: `docs/ja/projects/${projectId}`,
    ...(options.integrationBranch ? { integration_branch: options.integrationBranch } : {}),
    ...(options.catalog ? { catalog_path: "010-deliverables-catalog" } : {}),
    members_path: "030-project-management/pm-members.yaml",
    roles_path: "030-project-management/pm-roles.yaml",
    ...(options.register ? { project_register_path: "controls/project-register" } : {}),
    project_context: ["prj-overview"],
    run: {
      ...(options.exec ? { exec_defaults: ".specdojo/exec-defaults.yaml" } : {}),
      worktree_base: options.worktreeBase,
      ...(options.timeZone ? { register_date_timezone: options.timeZone } : {}),
    },
  };
}

export function writeNewFile(
  repoRoot: string,
  relPath: string,
  content: string,
  dryRun: boolean,
  locale: OutputLocale,
): boolean {
  const t = sharedTranslator(locale);
  const path = join(repoRoot, relPath);
  if (existsSync(path)) {
    process.stdout.write(`${t("scaffold.skipped", { path: relPath })}\n`);
    return false;
  }
  if (dryRun) {
    process.stdout.write(`${t("scaffold.wouldWrite", { path: relPath })}\n`);
    return true;
  }
  mkdirSync(dirname(path), { recursive: true });
  const schemaNames: Record<string, string> = {
    "agent-members.yaml": "agent-members",
    "exec-defaults.yaml": "exec-defaults",
    "pm-members.yaml": "pm-members",
    "pm-roles.yaml": "pm-roles",
  };
  const schemaName = schemaNames[relPath.split("/").at(-1)!];
  if (schemaName && !content.includes("yaml-language-server:"))
    content = `# yaml-language-server: $schema=${schemaModelineRef(path, `docs/specdojo/schemas/v1/${schemaName}.schema.yaml`)}\n${content}`;
  writeFileSync(
    path,
    /\.ya?ml$/.test(path) ? rewriteSchemaModeline(content, path) : content,
    "utf8",
  );
  process.stdout.write(`${t("scaffold.created", { path: relPath })}\n`);
  return true;
}

/**
 * 導入の直後のロール定義。組織定義がまだ無いため、標準のロールをすべて採用した形で始め、`based_on` と
 * `project_note` は書かない。
 */
export function roleDefinitions(answers: ProjectFileAnswers, t: InitTranslator): string {
  return dump(
    {
      id: `${answers.projectId}:pm-roles`,
      type: "project",
      status: "draft",
      title: t("roles.title", { project: answers.projectName }),
      rulebook: "specdojo:pm-roles-rulebook",
      version: 1,
      project_id: answers.projectId,
      roles: STANDARD_ROLES,
    },
    { lineWidth: 120, noRefs: true },
  );
}

/**
 * 最初の人に割り当てるロール。1 人で始めるときは全部の責務をその人が担うため、すべて割り当てる。
 * 前からあるロール定義は上書きしないので、そこに無いロールは割り当てない。
 */
export function firstMemberRoles(repoRoot: string, rolesPath: string | undefined): string[] {
  const known = loadKnownRoles(repoRoot, rolesPath);
  return known.size > 0 ? [...known] : STANDARD_ROLES.map(({ code }) => code);
}

export function humanRoster(
  answers: ProjectFileAnswers,
  roles: string[],
  t: InitTranslator,
): string {
  return dump(
    {
      id: `${answers.projectId}:pm-members`,
      type: "project",
      status: "draft",
      title: t("members.title", { project: answers.projectName }),
      rulebook: "specdojo:pm-members-rulebook",
      version: 1,
      project_id: answers.projectId,
      members: [
        {
          nickname: answers.nickname,
          display_name: answers.displayName,
          email: null,
          roles,
          type: "human",
          persona: "final-decision-maker",
          scheduler_strategy: "critical-first",
        },
      ],
    },
    { lineWidth: 120, noRefs: true },
  );
}

/** 登録簿の表示のファイル。`path` は `repoRoot` からの相対。登録簿の置き場が設定に無ければ空。 */
export function registerViewFiles(
  repoRoot: string,
  config: SpecDojoConfig,
  projectId: string,
  locale: OutputLocale,
): Array<{ path: string; content: string }> {
  const project = config.projects[projectId];
  const registerRel = getProjectRegisterPath(project);
  if (!registerRel) return [];
  const registerPath = join(repoRoot, registerRel);
  const paths: RegisterPaths = {
    projectId,
    projectRegisterPath: registerPath,
    executionPath: join(repoRoot, getProjectExecutionPath(project)),
    pjrIndexPath: join(registerPath, "pjr-index.md"),
    generatedPath: join(registerPath, "generated"),
    controlsGeneratedPath: join(dirname(registerPath), "generated"),
    registerDateTimeZone: resolveRegisterDateTimeZone(config, projectId),
    locale,
  };
  return generateDerivedViewFiles(paths, "all").map((view) => ({
    path: relative(repoRoot, view.path),
    content: view.content,
  }));
}
