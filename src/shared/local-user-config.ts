// `config set-user`（PJR-EW25）。手元の設定（主の作業ツリーの `.specdojo/specdojo.local.config.json`）に
// 使う人のニックネーム `user.nickname` を書く。名簿の nickname・別名でなければ書かずに止める。

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  LOCAL_CONFIG_RELATIVE_PATH,
  repositoryIdentityRoot,
  unknownUserNicknameMessage,
  USER_KEY,
} from "./local-config.js";
import {
  configHasMemberRoster,
  configRosterNicknames,
  readConfigUnvalidated,
} from "./specdojo-config.js";

export type SetLocalUserResult = { path: string; nickname: string; created: boolean };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Write `user.nickname` into the main working tree's local config of `rootDir`, keeping its other
 * keys. The roster is read from the shared config without validation, so a wrong nickname already
 * in the local config can be replaced.
 */
export function setLocalUserNickname(
  rootDir: string,
  nickname: string,
  options: { dryRun?: boolean; allowUnconfigured?: boolean } = {},
): SetLocalUserResult {
  const value = nickname.trim();
  if (!value) throw new Error("--nickname must be a non-empty string");
  const mainRoot = repositoryIdentityRoot(rootDir);
  const config = readConfigUnvalidated(mainRoot);
  if (!config) {
    throw new Error(
      `No config found: ${join(mainRoot, ".specdojo", "specdojo.config.json")}. Run specdojo init first.`,
    );
  }
  // 主の作業ツリーが project の文書を持たないブランチ（`main` など）なら、実行した作業ツリーの名簿と照合する。
  const ownConfig = readConfigUnvalidated(rootDir);
  const roster =
    ownConfig && !configHasMemberRoster(mainRoot, config)
      ? configRosterNicknames(rootDir, ownConfig)
      : configRosterNicknames(mainRoot, config);
  const message = !(options.allowUnconfigured && Object.keys(config.projects).length === 0)
    ? unknownUserNicknameMessage(value, roster)
    : undefined;
  if (message) throw new Error(message);

  const path = join(mainRoot, LOCAL_CONFIG_RELATIVE_PATH);
  const created = !existsSync(path);
  let local: Record<string, unknown> = { version: 1 };
  if (!created) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(path, "utf8")) as unknown;
    } catch (error) {
      throw new Error(
        `Invalid ${LOCAL_CONFIG_RELATIVE_PATH} (${path}): ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
    }
    if (!isRecord(parsed)) {
      throw new Error(`Invalid ${LOCAL_CONFIG_RELATIVE_PATH} (${path}): expected an object`);
    }
    local = parsed;
  }
  const next = { ...local, [USER_KEY]: { nickname: value } };
  if (!options.dryRun) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  }
  return { path, nickname: value, created };
}
