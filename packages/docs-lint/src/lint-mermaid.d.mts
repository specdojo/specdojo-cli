export interface MermaidBlock {
  file: string;
  line: number;
  type: string;
  code: string;
}
export interface MermaidParseResult extends MermaidBlock {
  status: "passed" | "error" | "unchecked";
  message?: string;
  parserType?: string;
}
export interface MermaidParser {
  entry: string;
  version: string;
  config: Record<string, unknown>;
}
export function extractMermaidBlocks(markdown: string, file: string): MermaidBlock[];
export function resolveMermaid(): MermaidParser;
export function checkMermaidBlocks(
  blocks: MermaidBlock[],
  parser: MermaidParser,
): Promise<MermaidParseResult[]>;
export function lintMermaid(
  patterns: string[],
  options?: {
    cwd?: string;
    stdout?: (message: string) => void;
    stderr?: (message: string) => void;
    resolveParser?: () => MermaidParser;
    checkBlocks?: (blocks: MermaidBlock[], parser: MermaidParser) => Promise<MermaidParseResult[]>;
  },
): Promise<number>;
export function runMermaidCommand(args: string[]): Promise<number>;
