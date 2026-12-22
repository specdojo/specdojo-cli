export const ja = {
  "dist.missing": "dist/ が存在しない",
  "dist.integrationBuildFailed": "直前の統合後ビルドが失敗した",
  "dist.outdated": "src が dist より新しい (src: {source}, dist: {dist})",
  "dist.outdatedSource": "src が dist より新しい (src: {source})",
  "dist.block":
    "specdojo: 中断: dist ビルドが古い: {detail}。`npm run build` を実行してから再試行してください（この検査を無効化する場合は {variable}=1）。",
  "dist.warn":
    "specdojo: 警告: dist ビルドが古い: {detail}。`npm run build` を実行して dist を更新してください（この検査を無効化する場合は {variable}=1）。",
  "dist.rebuildSkipped":
    "dist ビルドが古いが、typescript が未インストールのため再ビルドをスキップした（npm install を実行する）",
  "dist.rebuildNotStarted": "再ビルドを起動できなかった: {error}",
  "dist.rebuildFailed": "再ビルドが失敗した（終了コード {status}）。npm run build を手動で実行する",
  "dist.rebuilt": "{detail}ため dist を再ビルドした",
  "dist.checkFailed": "鮮度判定に失敗した: {error}",
  "package.unreadableVersion": "version を読み取れません: {path}",
  "registerSync.steps": 'Steps: "専用ブランチを register_sync から sync へ移し替える" in {url}',
  "gitattributes.header": "改行をそろえる（specdojo init / config init が追記）",
  "gitignore.header": "依存と specdojo の生成物（specdojo config init が追記）",
  "viewpoints.title": "レビュー観点一覧",
} as const;
