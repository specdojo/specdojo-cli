/**
 * 文書に書かれた値で表を引く。`constructor` など組み込みの名前の値で、オブジェクトの
 * 組み込みのメンバーを引かないようにする。
 */
export function ownValue<T>(record: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}
