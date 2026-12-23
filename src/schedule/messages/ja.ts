// schedule の日本語の文の表。鍵と差し込む値の正本。
// 段の説明（`description`）は agent への指示の文のため、ここへ移さない（PJR-BRCG）。
export const ja = {
  "track.title": "スケジュールトラック（{track}）",
  "track.completedTask": "完了済み",

  "strategy.title": "スケジュール戦略（{track}）",
  "strategy.bootstrapNote": "代表成果物の初期整備（bootstrap）で整った型を前提にする",

  "gate.firstPass": "初回パス完了",
  "gate.refinePass": "磨き込み完了",
  "gate.reviewPass": "レビュー完了",
  "milestone.domain": "ドメイン完了",
  "crossPass.dedup": "成果物間の正本選択・重複整理",

  "phase.bootstrap": "代表成果物・型の初期整備",
  "phase.retrofit": "実装調査・草案反映",
  "phase.context": "雛形作成・文脈の記入",
  "phase.draftGuided": "草案作成（型に沿う）",
  "phase.draftRecipe": "草案作成（recipe 主導）",
  "phase.draftFreeform": "草案作成（基準なし）",
  "phase.rulebookMaintenance": "rulebook の見直し",
  "phase.recipeMaintenance": "recipe の見直し",
  "phase.sampleMaintenance": "sample の見直し",
  "phase.templateMaintenance": "template の見直し",
  "phase.refine": "磨き込み・整合性確認",
  "phase.condense": "冗長さの整理",
  "phase.review": "完成版レビュー",
  "phase.reviewRetrofit": "完成版レビュー（実装照合）",
  "phase.finalize": "完成版確定",

  "approach.improveNeedsTarget": "improve-kata には kata_target が必要",
  "approach.kataNotNeeded": "{kind} は not-needed",
  "approach.improveKata": "{kind} を改善する",
  "approach.confirmDeliverable": "成果物を人間が確定する",
  "approach.confirmWithKata": "成果物と Kata 一式を人間が確定する",
  "approach.confirmNeedsScope": "confirm-with-kata-set には bootstrap_scope が必要",
  "approach.deduplicate": "成果物群の重複を整理する",
  "approach.reflectEvidence": "解決済み実装エビデンスを反映する",
  "approach.noEvidence": "解決済み evidence_refs がない",
  "approach.bootstrapNeedsScope": "bootstrap-kata-set には bootstrap_scope が必要",
  "approach.scopeHasNotNeeded": "bootstrap_scope に not-needed が含まれる",
  "approach.scopeAllUsable": "bootstrap_scope はすべて利用可能",
  "approach.bootstrapKata": "Kata 一式を初期整備する（成果物実在: {exists}）",
  "approach.ungradedKata": "grade がない Kata: {kinds}",
  "approach.draftWithContext": "人が雛形へ文脈を記入してから下書きする",
  "approach.contextNeedsKata":
    "draft-with-context には必要な Kata がすべて利用可能であることが必要",
  "approach.allKataUsable": "必要な Kata がすべて利用可能",
  "approach.recipeUsable": "recipe が利用可能",
  "approach.noUsableRecipe": "利用可能な recipe がない",
  "approach.assumedUsable": "grade の記録が無い配布物の Kata を usable とみなした: {kinds}",
  "approach.ruleOutsideScope": "approach_rules: scope にない local_id '{localId}'",
  "approach.duplicateRule": "approach_rules: local_id '{localId}' が重複している",
  "approach.missingIntent": "{localId}: approach_rules に intent 宣言がない",
  "approach.brokenReference": "{localId}: {kind} の宣言先が存在しない",
  "approach.undecided": "{localId}: approach を導出できない ({reasons})",

  "scope.unreadableCatalog": "{file}: id / domain が読み取れないため scope に含められない。",
  "scope.domainWithoutCatalog":
    "{source}: track '{track}' の domain '{domain}' に対応する dct-*.yaml が無い（scope から除外）。",
  "scope.invalidLocalIds": "scope.catalogs: {path} の local_ids は空でない文字列配列にする。",
  "scope.catalogNotFound": "scope.catalogs: カタログが見つからない: {path}",
  "scope.unresolved":
    "track '{track}' の scope を解決できない。epic の domains と dct-<domain>.yaml を用意するか、既存 strategy の scope.catalogs を先に定義する。",
  "scope.noGroups": "{path}: groups が無い。",
  "scope.unknownLocalId": "{catalogId}: scope.local_ids の '{localId}' がカタログに存在しない。",

  "crossDependency.unknown":
    "{field}: local_id '{localId}' は、この track の scope にも、完了済みの成果物にも、同じ場所のどのカタログにもありません。書き間違いなら直し、不要なら行を消してください。",
  "crossDependency.unreadableCatalogs":
    "読めないカタログがあり、そこに載っている可能性があります（{files}）。",
  "crossDependency.outsideTrack":
    "{field}: local_id '{localId}' はこの track の scope にありません。この依存は、生成する track の順番に入りません。",

  "owner.unknownRole": "owner '{owner}' は pm-roles.yaml に存在しない ({localId})。",
  "owner.unknownRoleFor": "{label} owner '{owner}' は pm-roles.yaml に存在しない。",
  "owner.outsideScope": "--owner {localId} は scope に含まれない成果物を指している（無視する）。",
  "owner.undetermined":
    "主担当ロールを決定できない成果物がある: {localIds}。--owner <local_id>=<ROLE> または --default-owner <ROLE> で明示する（done_criteria.roles はレビュー観点であり主担当ではない）。",
  "owner.rolesPathNotFound": "roles_path が見つからない: {path}",

  "document.kataNotNeeded":
    "{localId}: {kind} は not-needed と宣言されているため {kind}-maintenance を生成しない。",
  "document.ownerUnresolved": "{localId}: owner が解決できていない。",
  "document.undefinedPhaseSet": "未定義の phase_set '{name}' が profile から参照された。",
  "document.gateOwnerUndetermined":
    "phase gate の owner を決定できない。--gate-owner <ROLE> または --default-owner <ROLE> で明示する。",
  "document.singleDedup":
    "cross-deliverable-dedup と判定された成果物が 1 件しかない ({localId})。横断タスクは 2 件以上の成果物を対象にする。判定を見直す。",
  "document.dedupWithoutAuthor":
    "cross-deliverable-dedup を配置する前段フェーズが無い。対象 track に author フェーズ（bootstrap / retrofit / draft）を持つ成果物が必要。",
  "document.passOwnerUndetermined":
    "横断タスクの主担当を決定できない（対象成果物の owner が {owners}）。--owner {track}-dedup=<ROLE> で明示する。",
  "document.bootstrapCycle":
    "bootstrap 順序: {bootstrapId} が {localId} に依存しているため、逆向きの待ち合わせは生成しない。",
  "document.milestoneOwnerUndetermined":
    "group milestone の owner を決定できない。--milestone-owner <ROLE> または --default-owner <ROLE> で明示する。",
  "document.noOwnerRules": "owner_rules が空になる。判定済みの成果物が 1 件も無い。",

  "generate.projectMismatch":
    "生成した strategy の project id '{actual}' が '{expected}' と一致しない。",
  "generate.duplicateMilestone": "Milestone ID '{id}' が {first} と {second} で重複している。",
  "generate.duplicateLocalId": "local_id '{localId}' が {first} と {second} で重複している。",
  "generate.noProfile": "{localId}: strategy profile の選択結果が無い。",
} as const;
