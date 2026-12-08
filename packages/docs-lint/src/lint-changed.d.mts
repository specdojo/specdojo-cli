export function yamlPagePath(yamlPath: string): string;
export function withYamlPages(files: string[], pageExists?: (page: string) => boolean): string[];
export function selectFiles(kind: "md" | "fm", files: string[]): string[];
export function runChangedCommand(
  args: string[],
  options?: { listChanged?: () => string[]; run?: (argv: string[]) => number },
): number;
