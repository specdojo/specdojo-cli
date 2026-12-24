import { vi } from "vitest";

/**
 * Runs `run` as if the environment's default locale were `locale`: `localeCompare` without a locale
 * then sorts in that locale. The default locale of a running process cannot be changed.
 */
export async function withDefaultLocale<T>(locale: string, run: () => T | Promise<T>): Promise<T> {
  const spy = vi.spyOn(String.prototype, "localeCompare").mockImplementation(function (
    this: string,
    that: string,
    locales?: Intl.LocalesArgument,
    options?: Intl.CollatorOptions,
  ): number {
    return new Intl.Collator(locales ?? locale, options).compare(String(this), that);
  });
  try {
    return await run();
  } finally {
    spy.mockRestore();
  }
}
