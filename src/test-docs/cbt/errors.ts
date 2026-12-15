// CBT 向けの派生レポート（`kind: cbt-report`）で、設定・入力の誤りや不足のため検査できないことを表す。
// 終了コード 2 に当たる（PJR-6FRM の D7）。旧形式の設定の誤りは今のまま終了コード 1 とし、この型を使わない。
export class CbtInputError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "CbtInputError";
  }
}

export const CBT_INPUT_ERROR_EXIT_CODE = 2;

export function cbtFail(context: string, message: string): never {
  throw new CbtInputError(`${context}: ${message}`);
}
