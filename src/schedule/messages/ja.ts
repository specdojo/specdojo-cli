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

  // strategy の `description`。工程を担う agent（context・finalize では人）への指示。
  "phaseText.bootstrap":
    "型の作成条件から要否を判断し、代表成果物と必要な rulebook / recipe / sample / template を同じタスクで初期整備する。不要な3種は rulebook frontmatter へ not-needed と宣言し、必要な一式の構造・用語・粒度を整合させる。代表が既存なら型との整合に必要な範囲だけ直し、業務判断は確定しない。判断できない前提は推測せず result に残す。",
  "phaseText.retrofit":
    "成果物カタログの evidence_refs から現在動作を調査し、既存成果物・決定記録・プロジェクト文脈が示す意図された仕様、および done_criteria と照合する。一致する内容は成果物へ反映し、乖離は実装へ無条件に合わせず result に記録する。",
  "phaseText.context":
    "人が exec claim で着手を記録し、deliverable scaffold --project <project-id> --target <doc-id> で雛形を作成する。既存成果物は上書きせず、本文に `_CONTEXT_:` を付けて固定前提、制約、調査・選定を任せる範囲を記入する。result に対象と記入内容を記録し、exec complete で draft へ渡す。",
  "phaseText.draftGuided":
    "必要と宣言され、整備済みの rulebook / recipe / sample / template に沿って草案を作成する。利用可能な型を正本とし、根拠を確認できない内容は書かずに result へ確認事項として残す。",
  "phaseText.draftRecipe":
    "利用可能な recipe を主基準にして草案を作成する。sample / template が無い、または利用できない前提で、recipe の手順と成果物カタログの done_criteria を突き合わせながら構成を決める。",
  "phaseText.draftFreeform":
    "基準にできる型が無い状態で草案を作成する。成果物カタログの done_criteria、対応 schema、既存の類似成果物を根拠にし、参考にした文書と決めきれなかった論点を result に明示する。",
  "phaseText.refine":
    "整備済みの型と先行・隣接成果物を参照し、既存の草案を保守的に磨き込む。責務境界と depends_on に沿った情報の受け渡しを確認し、不足や不整合だけを最小限修正して done_criteria を満たす状態へ整える。",
  "phaseText.condense":
    "1 文書の冗長さを削る・まとめる・参照に置き換える。判断に要る背景・制約・例外・完了条件と意味を保ち、新しい内容を足さず、修正・保持した箇所と原因を result に記録する。",
  "phaseText.review":
    "完成版を変更せず、型と done_criteria、先行成果物との整合を照合する。判定結果と修正対象候補を根拠付きで review result に記録する。",
  "phaseText.reviewRetrofit":
    "完成版を変更せず、evidence_refs が示す現在動作、意図された仕様、done_criteria を照合する。実装との一致・乖離・未確認範囲を判定し、根拠と修正対象候補を review result に記録する。",
  "phaseText.finalize":
    "担当ロールがレビュー結果と done_criteria を最終確認し、成果物を完成版として確定する。bootstrap 対象では、同じタスクで整備した rulebook / recipe / sample / template もあわせて確認する。",
  "phaseText.rulebookMaintenance":
    "代表成果物の実績から rulebook の規則・判断基準を見直す。後続の段で recipe・sample・template を同期する。成果物本体はこの段で変更しない。実行時に対象が not-needed なら変更せず、その旨を result に記録して完了する。",
  "phaseText.recipeMaintenance":
    "改訂した rulebook に沿って recipe を同期する。問いと作成手順に責務を絞り、rulebook の規則を再定義しない。成果物本体はこの段で変更しない。実行時に対象が not-needed なら変更せず、その旨を result に記録して完了する。",
  "phaseText.sampleMaintenance":
    "改訂した rulebook に沿って sample を完成例として手入れする。共通サンプル文脈を用い、代表成果物を単純に複写せず、判断に要る場面・例外を拾う。成果物本体はこの段で変更しない。実行時に対象が not-needed なら変更せず、その旨を result に記録して完了する。",
  "phaseText.templateMaintenance":
    "改訂した rulebook に沿って template を同期する。骨組みに責務を絞り、必須の章・項目・表の列名を整合させ、説明や完成例を転載しない。成果物本体はこの段で変更しない。実行時に対象が not-needed なら変更せず、その旨を result に記録して完了する。",
  "phaseText.kataPolicy":
    "[[specdojo:rulebook-authoring-standard|Rulebook 記述標準]]の章立てに合わせ、rulebook に完成例の章を置かず sample へ外出しする。Markdown の第2〜第4階層の見出しに階層ごとの連番を付け、記述ガイドには章ごとの判断基準と良い例・悪い例を書く。sample は [[specdojo:clis-sample|CLI仕様の完成例]]程度の厚さとし、YAML は対象形式に合わせて内容を充実させる。recipe と template の要否を判断し、rulebook frontmatter に対応する ID または not-needed を宣言して理由を result に残す。実装・schema・リファレンスの値・構文・構造の詳細を再掲せず、正本を参照する。",
  "phaseText.dedup":
    "対象成果物を横断し、同じ事実・手順・定義が複数文書へ重複していないか確認する。各情報の正本を選び、他の文書は必要な要約と参照へ整理する。各成果物の固有責務と done_criteria は維持し、用語と受け渡しを統一する。",
} as const;
