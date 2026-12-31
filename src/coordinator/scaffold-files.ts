// 統括の配布物（`templates/coordinator/`）を、統括の project の ID と `base_path` に合わせて描画する。
// `config scaffold --coordinator` が書く中身と、`update`・`doctor`・`orchestrator brief` が比べる中身を
// 同じ関数で作る。設定の宣言と画面の表示は scaffold.ts が受け持つ。
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { SpecDojoConfig } from "../shared/specdojo-config.js";

/** 統括を起動できる provider。ほかの provider には、権限を絞る雛形が無い。 */
export const COORDINATOR_PROVIDERS = ["claude", "codex"] as const;
export type CoordinatorProvider = (typeof COORDINATOR_PROVIDERS)[number];

export function isCoordinatorProvider(value: string): value is CoordinatorProvider {
  return (COORDINATOR_PROVIDERS as readonly string[]).includes(value);
}

/** 描画に使う統括の project。`basePath` は POSIX 区切りで、末尾に `/` を付けない。 */
export type CoordinatorTarget = { projectId: string; basePath: string };

const SHARED_SKILL_FILE = {
  source: "skills/coordinator-orchestrator/SKILL.md",
  destination: ".agents/skills/coordinator-orchestrator/SKILL.md",
} as const;

/** provider ごとの、置き場が `base_path` で変わらないファイル。使っている provider の見分けにも使う。 */
const PROVIDER_FILES: Readonly<
  Record<CoordinatorProvider, readonly { source: string; destination: string }[]>
> = {
  claude: [
    {
      source: "claude/agents/coordinator-orchestrator.md",
      destination: ".claude/agents/coordinator-orchestrator.md",
    },
    {
      source: "claude/skills/coordinator-orchestrator/SKILL.md",
      destination: ".claude/skills/coordinator-orchestrator/SKILL.md",
    },
    {
      source: "claude/settings.coordinator.json",
      destination: ".specdojo/claude/settings.coordinator.json",
    },
  ],
  codex: [{ source: "codex/coordinator.md", destination: ".specdojo/codex/coordinator.md" }],
};

/**
 * Codex の rule の置き場。Codex は、最上位から作業フォルダまでの `.codex/` をすべて読む。最上位に
 * 置くと、同じリポジトリのほかの project のオーケストレーターまで close や push を拒まれるため、
 * 統括の作業フォルダ（`base_path`）の `.codex/` に置く。
 */
export function coordinatorCodexRulesPath(basePath: string): string {
  return `${basePath}/.codex/rules/coordinator.rules`;
}

/** 配る先のうち、`base_path` に依らないもの。配った記録から、統括を使っているかを見分ける。 */
export const COORDINATOR_MARKER_PATHS: readonly string[] = [
  SHARED_SKILL_FILE.destination,
  ...COORDINATOR_PROVIDERS.flatMap((provider) =>
    PROVIDER_FILES[provider].map((file) => file.destination),
  ),
];

/** 手元のファイルから、統括に使っている provider を選ぶ。 */
export function coordinatorProvidersInUse(
  exists: (relPath: string) => boolean,
): CoordinatorProvider[] {
  return COORDINATOR_PROVIDERS.filter((provider) =>
    PROVIDER_FILES[provider].some((file) => exists(file.destination)),
  );
}

/** `coordinator.manages` を宣言した project の ID。 */
export function declaredCoordinators(config: SpecDojoConfig): string[] {
  return Object.keys(config.projects).filter(
    (projectId) => config.projects[projectId]?.coordinator !== undefined,
  );
}

/**
 * 権限のパス・rule・起動 script に書ける `base_path` に直す。最上位そのものや外を指す値は、
 * 書き込みの許可がリポジトリ全体へ広がるため undefined を返す。glob や shell で特別な意味を持つ
 * 文字も同じく受け付けない。
 */
export function coordinatorBasePath(value: string): string | undefined {
  const path = value
    .trim()
    .replaceAll("\\", "/")
    .replace(/^(?:\.\/+)+/u, "")
    .replace(/\/+$/u, "");
  if (!/^[\p{L}\p{M}\p{N}_. /-]+$/u.test(path)) return undefined;
  // 先頭の `-` は、起動 script でオプションと読まれる。
  if (path.startsWith("-")) return undefined;
  const parts = path.split("/");
  return parts.some((part) => part === "" || part === "." || part === "..") ? undefined : path;
}

/** 雛形の差し込む場所を埋める。置き換えた値の中を、もう一度置き換えない。 */
export function fillCoordinatorTemplate(
  template: string,
  values: Readonly<Record<string, string>>,
): string {
  return template.replace(/_[A-Z]+(?:_[A-Z]+)*_/gu, (token) =>
    Object.hasOwn(values, token) ? values[token]! : token,
  );
}

/** 配るファイルの相対パス（POSIX 区切り）と中身。 */
export async function renderCoordinatorFiles(options: {
  packageRoot: string;
  target: CoordinatorTarget;
  providers: readonly CoordinatorProvider[];
}): Promise<Map<string, string>> {
  const { packageRoot, target, providers } = options;
  const files = [
    SHARED_SKILL_FILE,
    ...providers.flatMap((provider) => PROVIDER_FILES[provider]),
    ...(providers.includes("codex")
      ? [
          {
            source: "codex/coordinator.rules",
            destination: coordinatorCodexRulesPath(target.basePath),
          },
        ]
      : []),
  ];
  const rendered = new Map<string, string>();
  for (const { source, destination } of files) {
    const template = await readFile(
      join(packageRoot, "templates", "coordinator", ...source.split("/")),
      "utf8",
    );
    rendered.set(
      destination,
      fillCoordinatorTemplate(template, {
        _PROJECT_ID_: target.projectId,
        _PROJECT_BASE_PATH_: target.basePath,
      }),
    );
  }
  return rendered;
}

/** 統括の起動 script。権限の設定を外して起動しないよう、設定の指定まで script に書く。 */
export function coordinatorLaunchScript(
  provider: CoordinatorProvider,
  target: CoordinatorTarget,
): { name: string; command: string } {
  const launch = `specdojo orchestrator launch --provider ${provider} --project ${target.projectId}`;
  if (provider === "claude") {
    return {
      name: "orch:coordinator:claude",
      command: `${launch} -- --agent coordinator-orchestrator --model opus --settings .specdojo/claude/settings.coordinator.json`,
    };
  }
  // npm は Windows で cmd.exe を使うため、空白のあるパスは二重引用符で囲む。
  const directory = target.basePath.includes(" ") ? `"${target.basePath}"` : target.basePath;
  // `--sandbox` は launch が参照先のために足すことがあり、2 度渡すと Codex が止まるため `-c` で渡す。
  return {
    name: "orch:coordinator:codex",
    command: `${launch} --prompt-file .specdojo/codex/coordinator.md -- -C ${directory} -m gpt-6.1-sol -c sandbox_mode=workspace-write -c approval_policy=on-request`,
  };
}
