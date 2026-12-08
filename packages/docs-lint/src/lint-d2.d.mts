export type D2Block = { file: string; line: number; code: string };
export function extractD2Blocks(markdown: string, file?: string): D2Block[];
export function assertD2Version(): void;
export function validateD2(code: string): void;
export function lintD2(
  patterns: string[],
  options?: {
    cwd?: string;
    stdout?: (text: string) => void;
    stderr?: (text: string) => void;
  },
): number;
export function runD2Command(args: string[]): number;
