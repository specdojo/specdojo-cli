/** 登録簿の `origin_repository` と、設定の `repository_name` に使える名前。 */
export const REPOSITORY_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

export function isRepositoryName(value: unknown): value is string {
  return typeof value === "string" && REPOSITORY_NAME_PATTERN.test(value);
}
