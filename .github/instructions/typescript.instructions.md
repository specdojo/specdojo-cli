---
applyTo: "{src,tools,tests,scripts}/**/*.ts"
---

# TypeScript 実装ルール

このプロジェクトで TypeScript を実装・更新する際の共通ルールです。

## 1. 基本方針

- `strict` 前提で、型エラーを隠さずに実装する。
- 既存の関数分割、命名、エラー処理、CLI 出力のスタイルに合わせる。
- 読みやすさを優先し、過度な抽象化や将来用の汎用化は避ける。
- 公開 API、CLI の引数、出力形式、ファイル形式を変更する場合は、互換性への影響を明示して最小変更にする。

## 2. モジュールと import

- ESM と `NodeNext` を前提にする。
- Node.js 標準ライブラリは `node:` プレフィックスで import する。
- 相対 import は、既存コードの書式に合わせる。
- 未使用の import、変数、型定義を残さない。
- 循環依存を増やさず、共通処理は既存の shared module があればそこへ寄せる。
- `src/shared/` は依存の根とし、ほかの `src/` の機能や CLI の入口を import しない。`src/commands/` と `src/specdojo.ts` は CLI の組み立てに専念させ、ほかの機能から import しない。これらの向きは ESLint の `no-restricted-imports` で error として検査する。
- `src/commands/` にはコマンドの登録（オプションの定義と、機能の関数の呼び出し）だけを置き、処理の本体は機能ごとのディレクトリ（`src/init/`・`src/build/`・`src/orchestrator/` など）に置く。`src/commands/` から `node:` のモジュールを import しないことを `no-restricted-imports` で error として検査する。
- 機能どうしの循環依存は、上記の共通規則へ例外を足して固定せず、循環する組ごとの登録簿項目で解消してから、その組の依存方向を ESLint に追加する。PJR-QQKY・PJR-WSET・PJR-Q4CD で循環が解消した 7 組（`register`・`schedule`・`job`・`grade` は `exec` を import しない、`review` は `grade` を import しない、`docs` は `catalog` を import しない、`schedule` は `dashboard` を import しない）は `no-restricted-imports` で error として検査している。
- git hook（lefthook）や `prepare` から起動するスクリプトは、依存が未インストールでも動く必要がある。入口は Node 標準だけで動く plain JS（`.mjs`）とし、`tsx` などの devDependency を必要とする実装を直接呼ばない。前例は `tools/install-lefthook.mjs` である。
- 入口では、実行環境の前提（linked worktree かどうか、`node_modules` が存在するか）を判定してから本処理へ委譲する。判定処理そのものが依存を必要とすると、判定へ到達する前に失敗する。

```typescript
import { readFile } from "node:fs/promises";
import path from "node:path";
```

## 3. 型設計

- `any` は原則使用しない。外部入力など型が不明な値は `unknown` で受け、検証してから扱う。
- オブジェクト構造は `interface` または `type` で明示する。既存で同等の型がある場合は再利用する。
- 文字列リテラルの集合は union type で表す。
- nullability は明示し、`undefined` / `null` の混在を避ける。
- 型アサーションは最後の手段とし、使う場合は直前で検証済みであることが分かる形にする。

```typescript
type TaskStatus = "todo" | "doing" | "done";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
```

## 4. 関数と制御フロー

- 関数は 1 つの責務に絞り、入力、変換、出力の境界を分ける。
- `src/**/*.ts` のファイルは空行とコメントを除き 1,000 行以内、関数は 200 行以内を目安とする。
- ESLint の `max-lines` と `max-lines-per-function` の warn は、直ちに失敗とするのではなく、モジュールや関数の責務を見直して分割する候補として扱う。
- 早期 return でネストを浅くする。
- 非同期処理は `async` / `await` を使い、Promise の握りつぶしをしない。
- 配列操作は意図が明確な場合に `map` / `filter` / `flatMap` / `reduce` を使う。複雑になる場合は通常のループを使う。
- 例外を投げる関数と、結果を返して呼び出し側で扱う関数の責務を混在させない。

## 5. 外部入力とファイル処理

- CLI 引数、環境変数、YAML/JSON/Markdown 由来の値は信頼せず、必須項目・型・範囲を検証する。
- パスは文字列連結ではなく `node:path` で組み立てる。
- ファイル I/O は `node:fs/promises` を優先する。
- 文字コードは UTF-8 を前提にし、読み書き時に明示する。
- 生成ファイルや入力ファイルの順序が結果に影響する場合は、ソートして再現性を確保する。

## 6. エラー処理

- エラーメッセージには、対象ファイル、対象 ID、操作名など原因調査に必要な文脈を含める。
- 例外を再送出する場合は、元のエラー情報を失わない。
- CLI で複数対象を処理する場合、可能なら対象ごとに失敗を記録し、最後に集約して報告する。
- ユーザー入力の不備と実装上の不具合を区別できるメッセージにする。

## 7. 命名とコメント

- 変数・関数は `camelCase`、型・interface・class は `PascalCase` を使う。
- 複数の英単語を組み合わせる場合は camelCase の語境界を省略しない（例: `closeCmd`、`buildScope`）。単語を小文字で連結した名前は Code Spell Checker に未知語として検出されるため使わない。
- boolean は `is` / `has` / `can` / `should` などで意味が分かる名前にする。
- 略語は既存で定着しているものだけ使う。新たな略語を導入する場合は、省略前の完全な英単語を使う（例: `idx` → `index`、`len` → `length`、`cnt` → `count`）。
- コメントは、コードから読み取れない意図、制約、例外的判断を補足する場合にのみ書く。

## 8. テストと検証

- TypeScript 変更後は、少なくとも `npm run typecheck` を実行して型エラーがないことを確認する。`tsc -b` がルートの `tsconfig.json` の `references` を辿るため、`src` だけでなく `tests` と `tools` も対象になる。
- `dist` の生成物を確認する必要がある場合は `npm run build` も実行する。`npm run build` は `src` のみを対象とするので、型チェックの代わりにはならない。
- `npm run lint:ts` で ESLint（`@typescript-eslint/no-explicit-any`、`consistent-type-imports` 等）のエラーがないことを確認する。自動修正可能なものは `npm run lint:ts:fix` で一括修正する。
- Markdown や schema 生成に影響する変更では、必要に応じて `npm run lint:md`、`npm run lint:fm`、`npm run validate:schema` を実行する。
- CLI の挙動を変える場合は、代表的な入力で実行結果を確認する。

## 9. 禁止事項

| 禁止事項                                              | 理由                                                                                    |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `any` を安易に使う                                    | `strict` の利点を失い、実行時エラーを招くため                                           |
| `as` で検証なしに型を押し込む                         | 不正な外部入力を見逃すため                                                              |
| `// @ts-ignore` / `// @ts-expect-error` を常用する    | 型エラーの原因を残したままにするため                                                    |
| パスを `/` 連結の文字列で組み立てる                   | OS 差異や正規化漏れの原因になるため                                                     |
| 例外を空の `catch` で握りつぶす                       | 障害調査が困難になるため                                                                |
| 実行順が必要な処理で暗黙のファイル列挙順に依存する    | 環境差で出力が変わるため                                                                |
| hook や `prepare` の入口を devDependency に依存させる | 依存が未インストールの環境で起動できず、hook の失敗が呼び出し元の操作ごと失敗させるため |
