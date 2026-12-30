export const ADVISORY_URL: string;
export function isVulnerableVite(version: string | undefined): boolean | undefined;
export function acceptsExternalConnections(args: string[]): boolean;
export function resolveViteVersion(vitepressPackagePath: string): string | undefined;
export function devExposureError(args: string[], vitepressPackagePath: string): string | undefined;
