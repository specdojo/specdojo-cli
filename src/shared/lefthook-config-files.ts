/**
 * The configuration files that lefthook loads by itself from the root of a repository. A `-local`
 * file is merged over the main one, so it runs commands even when the main file is unchanged.
 * `lefthook-config-files.integration.test.ts` compares this list with the installed lefthook.
 */
export const LEFTHOOK_CONFIG_FILES: readonly string[] = [
  "lefthook",
  ".lefthook",
  ".config/lefthook",
].flatMap((name) =>
  [name, `${name}-local`].flatMap((stem) =>
    ["yml", "yaml", "json", "jsonc", "toml"].map((extension) => `${stem}.${extension}`),
  ),
);
