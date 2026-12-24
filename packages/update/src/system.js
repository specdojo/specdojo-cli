// 道具が実際に外へ出る処理（npm への問い合わせ、tar、コマンドの実行）。単体テストでは run.js の
// deps で差し替える。コマンドは shell を通さずに起動する（Windows の npm などの .cmd は platform-spawn.js が組み立てる）。

import { execFile, spawn } from "node:child_process";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { platformSpawn } from "./platform-spawn.js";

const execFileAsync = promisify(execFile);

/** @param {unknown} error */
function errorMessage(error) {
  if (error && typeof error === "object" && "stderr" in error) {
    const stderr = String(error.stderr).trim();
    if (stderr !== "") return stderr;
  }
  return error instanceof Error ? error.message : String(error);
}

/** @param {string[]} args @param {string} [cwd] */
async function execNpm(args, cwd) {
  const invocation = platformSpawn("npm", args);
  const { stdout } = await execFileAsync(invocation.command, invocation.args, {
    ...(cwd ? { cwd } : {}),
    encoding: "utf8",
    ...invocation.options,
  });
  return stdout;
}

/**
 * `npm view <name>@<spec> version --json` の版。範囲のときは最も新しい版。
 * @param {string} name
 * @param {string} spec
 */
export async function resolveRegistryVersion(name, spec) {
  let stdout;
  try {
    stdout = await execNpm(["view", `${name}@${spec}`, "version", "--json"]);
  } catch (error) {
    throw new Error(`npm view ${name}@${spec} failed: ${errorMessage(error)}`, { cause: error });
  }
  const parsed = JSON.parse(stdout.trim() === "" ? "null" : stdout);
  const version = Array.isArray(parsed) ? parsed.at(-1) : parsed;
  if (typeof version !== "string" || version === "") {
    throw new Error(`npm view ${name}@${spec} returned no version`);
  }
  return version;
}

// Git Bash の GNU tar は `-f C:\...` の `C:` を remote の host と読む。tarball の置き場を cwd にし、
// ファイル名だけを渡す。
/** @param {string} tarballPath */
export async function readTarballVersion(tarballPath) {
  let stdout;
  try {
    ({ stdout } = await execFileAsync(
      "tar",
      ["-xzOf", path.basename(tarballPath), "package/package.json"],
      { cwd: path.dirname(path.resolve(tarballPath)), encoding: "utf8" },
    ));
  } catch (error) {
    throw new Error(
      `Cannot read package/package.json from ${tarballPath}: ${errorMessage(error)}`,
      { cause: error },
    );
  }
  const parsed = JSON.parse(stdout);
  if (parsed && typeof parsed.version === "string") return parsed.version;
  throw new Error(`package/package.json in ${tarballPath} has no version`);
}

/** @param {string} tarballPath @param {string} destinationDir */
async function extractTarball(tarballPath, destinationDir) {
  try {
    await execFileAsync("tar", ["-xzf", path.basename(tarballPath), "-C", destinationDir], {
      cwd: path.dirname(path.resolve(tarballPath)),
    });
  } catch (error) {
    throw new Error(`Cannot extract ${tarballPath}: ${errorMessage(error)}`, { cause: error });
  }
  return path.join(destinationDir, "package");
}

/**
 * tarball はそのまま、npm の版は `npm pack` で一時の置き場へ落として取り出す。
 * @param {{ name: string; version: string; tarballPath?: string }} source
 * @param {string} destinationDir
 */
export async function materializePackage(source, destinationDir) {
  if (source.tarballPath) return extractTarball(source.tarballPath, destinationDir);
  try {
    await execNpm(
      [
        "pack",
        `${source.name}@${source.version}`,
        "--pack-destination",
        destinationDir,
        "--silent",
      ],
      destinationDir,
    );
  } catch (error) {
    throw new Error(`npm pack ${source.name}@${source.version} failed: ${errorMessage(error)}`, {
      cause: error,
    });
  }
  const tarballs = (await readdir(destinationDir)).filter((name) => name.endsWith(".tgz")).sort();
  if (tarballs.length === 0) {
    throw new Error(`npm pack ${source.name}@${source.version} produced no tarball`);
  }
  return extractTarball(
    path.join(destinationDir, /** @type {string} */ (tarballs[0])),
    destinationDir,
  );
}

export function makeTempDir() {
  return mkdtemp(path.join(tmpdir(), "specdojo-update-"));
}

/** @param {string} dir */
export async function removeDir(dir) {
  await rm(dir, { recursive: true, force: true });
}

/**
 * コマンドを流し、終了コードを返す。出力はそのまま端末へ流す。
 * @param {{ command: string; args: string[] }} command
 * @param {string} cwd
 * @returns {Promise<number>}
 */
export function runCommand(command, cwd) {
  return new Promise((resolve, reject) => {
    const invocation = platformSpawn(command.command, command.args);
    const child = spawn(invocation.command, invocation.args, {
      cwd,
      stdio: "inherit",
      ...invocation.options,
    });
    child.on("error", (error) => {
      reject(new Error(`Cannot start ${command.command}: ${error.message}`, { cause: error }));
    });
    child.on("close", (code) => resolve(code ?? 1));
  });
}
