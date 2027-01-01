// grade の日本語の文の表。鍵と差し込む値の正本。
// `plan.*` と `reporter.*` は採点の agent への指示で、指摘を書く言語も指定する。旧結果の指摘を日本語へ
// 訳す翻訳者への plan の文は、日本語の表示のためだけに使うので、ここに置かない。
export const ja = {
  "structure.yamlMetadataMissing": "YAML のメタ情報 {key} が未設定です。",
  "structure.frontmatterMissing": "Frontmatter の specdojo.{key} が未設定です。",
  "structure.headingMissing": "本文に H1 見出しがありません。",
  "placeholder.unresolved": "未解決の {markers} が残っています。",
  "placeholder.incomplete":
    "決める人と決める時機がそろっていない {markers} が {count} 件残っています（本文の行: {lines}）。同じ項目に「決める人: 」「決める時機: 」を書き足すか、決めて印を外してください。",

  "size.messagePrefix": "大きさの指標:",
  "size.sampleRatio":
    "本文が宣言された sample（{sample}）の {ratio} 倍（{characters} 字、sample は {sampleCharacters} 字）で、上限（minor {minor} 倍・major {major} 倍）を超えています。正本の再掲や同じ判断の言い直しを削る・まとめる・参照に置き換えてください。",
  "size.sampleRatioAdjusted":
    "本文（{characters} 字）が、項目の数に合わせて補正した基準（{adjustedCharacters} 字）の {adjustedRatio} 倍で、上限（minor {minor} 倍・major {major} 倍）を超えています。項目は本文 {items} 件・sample（{sample}、{sampleCharacters} 字）{sampleItems} 件で、補正しない比は {ratio} 倍です。正本の再掲や同じ判断の言い直しを削る・まとめる・参照に置き換えてください。",
  "size.growthRatio":
    "本文が前回の grade の時点（{previousCharacters} 字）から {ratio} 倍（{characters} 字）に増え、上限（minor {minor} 倍・major {major} 倍）を超えています。手直しで足した記述が既存の判断の言い直しや正本の再掲になっていないか確かめ、削る・まとめる・参照に置き換えてください。",
  "size.operationsRatio":
    "文書の運用・検証の章が本文の {ratio}（{characters} 字）を占め、上限（minor {minor}・major {major}）を超えています。共通の正本（ドキュメントメタ情報標準など）にある運用の記述の再掲と、文書の品質の検査を業務の検証に入れた記述を、正本への参照に置き換えてください。",

  "discovery.unreadableCatalogs":
    "読めないカタログが {count} 件あるため、対象を決められません。直してから流し直してください: {files}",
  "discovery.unreadableResult": "grade: skipped {path}: 採点結果を読めません（{reason}）",
  "discovery.unreadableRulebookResult":
    "grade: {path}: rulebook の採点結果を読めないため、評価の日時を比べられません（{reason}）",
  "discovery.unreadableSchedule":
    "schedule を読めないため、割り当てのない文書を決められません。直してから流し直してください: {path}（{reason}）",
  "discovery.skippedCount": "grade: 読めないため対象から飛ばした文書: {count} 件",
  "discovery.deprecatedCount":
    "grade: 非推奨（status: deprecated）のため対象から外した型の文書: {count} 件。採点するには --path か --kata で名指ししてください",
  "recheck.unreadableResult": "recheck: {path}: 採点結果を読めません（{reason}）",

  "run.kataComplete": "完了 (complete)",
  "run.kataPending": "未実行 (pending)",
  "run.kataFailed": "失敗 (failed)",
  "run.targetChanged":
    "{path}: 前回の採点（{gradedAt}）は --target {previous} ですが、今回は --target {target} です。採点は続けます。種類の指定が正しいか確かめてください",
  "run.targetNotKata":
    "{path}: 種類が {type} の文書は型（kata）ではありませんが、--target kata が指定されています。採点は続けます。--target deliverable の誤りでないか確かめてください",

  "plan.size.characters": "- 本文の文字数（空白・表の区切り行を除く）: {characters} 字",
  "plan.size.sample":
    "- 宣言された sample（{sample}）との比: {ratio} 倍（sample は {characters} 字）",
  "plan.size.items":
    "- 項目の数: 本文は表の行 {rows}・ID を持つ節 {blocks}・図の関係線 {edges}、sample は {sampleRows}・{sampleBlocks}・{sampleEdges}",
  "plan.size.adjusted":
    "- 項目の数に合わせて補正した基準: {characters} 字（補正後の比 {ratio} 倍。補正は sample より多い項目の分だけ）",
  "plan.size.sampleLimits": "- この文書の上限: minor {minor} 字・major {major} 字",
  "plan.size.growth": "- 前回の grade の時点からの増え方: {ratio} 倍（前回は {characters} 字）",
  "plan.size.operations": "- 文書の運用・検証の章の割合: {percent}%（{characters} 字）",
  "plan.size.intro":
    "CLI が LLM を使わずに測った値である。`{viewpoint}` の判定にだけ使い、ほかの viewpoint の判定に使わない。",
  "plan.size.exceeded":
    "上限を超えた指標: {severities}。`{viewpoint}` では、共通の正本にある運用の記述の再掲と、同じ判断の複数の章での言い直しを重点的に探し、削る・まとめる・参照に置き換えられる箇所を行番号つきの finding で示す。指標の finding は `grade apply` が付けるため、agent は指標そのものを finding にしない。削れる箇所を minor 以上の finding で示した場合だけ、指標の重大度で減点される。上限を超えた分が判断に要る背景・制約・例外・完了条件で、削れる箇所がない場合は finding を付けず、根拠にその旨を書く。",
  "plan.size.withinLimits": "上限を超えた指標はない。長さを理由に判定を変えない。",
  "plan.criteria.heading": "### 3.4. 完了条件（done_criteria）",
  "plan.criteria.intro":
    "成果物カタログが対象へ宣言する完了条件である。viewpoint と rubric による level 判定とは別の軸として、各条件を現在の本文の根拠だけで `satisfied` / `unsatisfied` のどちらかに判定する。score や level の高低から充足を推論せず、条件文が要求する内容を本文で確認できるかだけで判定する。`roles` は条件の確認責任を持つ Role code、`viewpoint` は条件を見る観点であり、`evaluation: discretionary` の観点に紐づく条件も本文の根拠で一次判定する。",
  "plan.criteria.viewpoint": "{id}（{title}）",
  "plan.listSeparator": "・",
  "plan.embed.frontmatter": "Frontmatter（`finding.line` の行番号対象外）:",
  "plan.none": "- なし",
  "plan.embed.yaml": "YAML 全文（左端は元ファイルの1始まりの行番号であり、`finding.line` に使う）:",
  "plan.embed.body": "本文（左端は `finding.line` と同じ、Frontmatter を除く1始まりの行番号）:",
  "plan.role.target": "評価対象",
  "plan.role.reference": "参考資料",
  "plan.role.example": "良い実例",
  "plan.line.yaml": "元の YAML ファイルの1始まりの行番号",
  "plan.line.body": "Frontmatter とその直後の空行を除く本文の1始まりの行番号（通常は H1 が1行目）",
  "plan.intro":
    "この plan は grade pipeline の executor stage 用である。評価と根拠の記述だけを行い、GradeSubmission JSON は作成しない。`grade apply` が最終応答の marker を機械的に解析して GradeSubmission を生成し、契約を満たさない応答は拒否して executor を再実行する。",
  "plan.task":
    "評価対象 `{path}` を共通 viewpoint と category rubric で 0-4 判定する。deterministic viewpoint は CLI が判定するため、agent の出力には含めない。",
  "plan.references.heading": "### 参考資料",
  "plan.references.intro":
    "参考資料は評価対象ではなく、成果物間整合を判定するための材料である。参考資料自体を評価しない。",
  "plan.references.standard":
    "`-authoring-standard.md` で終わる参考資料は評価対象の種類の書き方の標準であり、章構成・記述・Frontmatter・禁止事項を判定する物差しとして使う。",
  "plan.example.heading": "### 良い実例（比較リファレンス）",
  "plan.example.intro":
    "`status: ready` の文書から選んだ比較材料である。記載水準を具体化するために使い、評価対象へ含めず、内容を正解として機械的に模倣しない。`ready` は品質保証ではないため、実例自体の問題を評価対象へ転用しない。",
  "plan.embed.heading": "### 埋め込み資料",
  "plan.embed.intro":
    "評価対象・参考資料・良い実例を plan 生成時点の内容で埋め込む。埋め込み部分は {characters} 文字（上限 {limit} 文字）である。",
  "plan.embed.fallback":
    "警告: 埋め込み部分が {characters} 文字となり、上限 {limit} 文字を超えたため、本文を埋め込まずパス参照へフォールバックした。",
  "plan.steps.readEmbeddedYaml":
    "1. plan の「埋め込み資料」にある YAML 全文を読む。左端の番号を finding の `line` に使う。",
  "plan.steps.readEmbeddedBody":
    "1. plan の「埋め込み資料」にある評価対象の本文を全文読む。左端の番号を finding の `line` に使う。",
  "plan.steps.readEmbeddedReferences":
    "2. 埋め込まれた参考資料と良い実例がある場合はすべて読む。ファイル読み取りツールと検索ツールを使わず、plan に埋め込まれた資料だけで判定し、参考資料や良い実例を評価対象と混同しない。",
  "plan.steps.readTarget":
    "1. 評価対象をファイル読み取りツールで全文読み、実行ログに読み取り操作を残す。plan に対象本文は埋め込まれていないため、この手順を省略しない。",
  "plan.steps.readReferences":
    "2. 参考資料と良い実例がある場合は列挙された全ファイルを全文読み、実行ログに各パスの読み取り操作を残す。参考資料や良い実例を評価対象と混同しない。",
  "plan.steps.compareExample":
    "3. 良い実例がある場合は、章ごとの具体性、根拠の密度、過不足を評価対象と比較して記載水準を判定する。表現の類似や実例自体の欠点を評価理由にせず、rubric と viewpoint を最終的な判定基準にする。",
  "plan.steps.judge":
    "4. 評価対象を次の rubric と viewpoint に照らし、各 viewpoint を 0-4 で判定する。ある viewpoint の finding の有無から、ほかの viewpoint の判定を推論しない。",
  "plan.steps.markers":
    "   - `_TODO_`・`_UNDECIDED_`・`_ASSUMPTION_` が残っていることは、CLI が判定する。決める人と決める時機が書いてある `_UNDECIDED_`・`_ASSUMPTION_` は判断待ちであり、印が残ることや値が未確定であることだけを理由に、指摘や level の引き下げをしない。前回の指摘にあっても、理由がそれだけなら再掲しない。決めるまでの扱いが本文と矛盾する、影響する項目が分からないなど、別の問題は指摘する。",
  "plan.steps.language":
    "5. 判定根拠と新しい finding の message は日本語で記述する。固有名詞・識別子・引用は原文を保ってよい。",
  "plan.steps.finding":
    "6. level 3 以下には finding を付ける。finding には severity（blocker / major / minor / note）、指摘の対象そのものの行番号 `line`、具体的な修正理由を含める。level 4 は finding なしとする。",
  "plan.steps.findingYaml":
    "6. level 3 以下には finding を付ける。finding には severity（blocker / major / minor / note）、指摘の対象そのものの行番号 `line`、具体的な修正理由を含める。コメント・メタ情報を含む YAML 全文を評価し、Markdown の見出しや Frontmatter を要求しない。level 4 は finding なしとする。",
  "plan.steps.line": "   - `line` は{basis}とする。{adjustment}",
  "plan.steps.lineAdjustment": "ファイル読み取りツールが示す番号からは、H1 より前の行数を引く。",
  "plan.steps.lineTarget":
    "   - 対象の直前の行ではなく、対象の行を示す。表の中の指摘は該当するデータの行、複数行にわたる対象は最初の行とする。空行・表の罫線・コードの囲みの行は示さない。",
  "plan.steps.missingYaml":
    "   - 対象の行がない欠落の指摘は、足すべき場所の親のキーの行を示す。親のキーがない場合と文書全体の指摘は、文書の `id` の行を示す。",
  "plan.steps.missingBody":
    "   - 対象の行がない欠落の指摘は、足すべき章の見出しの行を示す。章そのものがない場合と文書全体の指摘は、H1 の行を示す。",
  "plan.steps.quote":
    "   - `FINDING` の次の行に `QUOTE: <引用>` を付ける。示した行から、ほかの行と区別できる短い連続した部分（目安は10〜60文字）を一字一句写し、行番号・省略記号・囲みの記号を足さない。`grade apply` が本文と照合し、`line` のずれを直す。",
  "plan.steps.cause":
    "   - 各 finding の `QUOTE` の次の行に `CAUSE: <JSON>` を1行で記す。原因は `{document}`、または `{kata}` とする（kind は1種類を選ぶ）。冗長さに限らず全 viewpoint で原因を判断する。成果物が宣言した rulebook とそこから辿る Kata を根拠とし、Kata の問題箇所を実際に読んで location に示せる場合だけ kata とする。資料にない・箇所を示せない場合は document とする。原因は点数・判定・前の指摘の引き継ぎを変えない。",
  "plan.causeLocation": "Kata 内の見出し・行・引用箇所",
  "plan.steps.noCause": "   - Kata そのものの grade では原因を付けず、`CAUSE` 行を出力しない。",
  "plan.steps.previous":
    "7. 前回の指摘を1件ずつ対象の現在内容と照合し、解消済みか確認する。未解消なら「前回の指摘」に示した message を一字一句変えずに今回の finding に含め（英語で示された場合も訳さずそのまま再掲する）、severity は前回と同等以上を指定する。前回の指摘の `line` は今の本文での位置であり、その行の文は示していない。`location` が `changed-after-previous-grade` の指摘は、前回の評価の後に該当箇所が変わっており、`previous_anchor` は前回の時点の文で、今の本文の引用には使えない。",
  "plan.steps.repeatQuote":
    "   - 再掲する指摘には、手順6に従って今の対象の行と、その行から写した `QUOTE` を必ず示す。`QUOTE` がない再掲と、引用が今の本文にない再掲は、`grade apply` が今回の結果から外す。",
  "plan.steps.repeatOnlyLocated":
    "   - 今の本文のどこに問題があるかを示せない指摘は再掲しない。解消済みのほか、前回の指摘が誤りで本文に当てはまらない場合もある。",
  "plan.steps.previousRule":
    "   - 前回の rule は前回評価時の分類として扱い、各 viewpoint は現在の根拠から独立に評価する。前回の問題が解消され、別の軽微な問題だけが残るため severity を引き下げる場合は、その根拠を新しい finding の message に含める。",
  "plan.steps.independent":
    "8. 前回の指摘の確認だけで終了せず、前回の指摘にない問題もすべての viewpoint で独立して検出する。",
  "plan.steps.criteria":
    "9. 完了条件（done_criteria）を1件ずつ本文の根拠と照合し、`satisfied` / `unsatisfied` を判定する。viewpoint の level や総合 score とは独立した判定であり、level が高いことを理由に条件を満たしたとみなさない。`unsatisfied` には不足している内容を日本語で1行に記す。",
  "plan.previous.heading": "### 3.1. 前回の指摘",
  "plan.previous.intro":
    "grade result サイドカーに記録された前回の finding を示す。対象本文には評価コメントを書き込まない。",
  "plan.size.heading": "### 3.{number}. 大きさの指標",
  "plan.finish.complete":
    "1. すべての agent viewpoint の判定と、必要な finding が揃っていることを確認する。",
  "plan.finish.markers":
    "2. 最終応答では各 viewpoint を次のマーカーで1回ずつ宣言する。マーカー間には根拠や検討過程を自由形式で詳しく記述してよい。JSON は `CAUSE` 行の値だけに用い、Markdown コードフェンスや GradeSubmission は出力しない。",
  "plan.finish.lines":
    "3. `LEVEL` と各 `FINDING` は `grade apply` が機械的に読み取る申告値である。marker・`LEVEL`・`FINDING`・`QUOTE` はそれぞれ行頭に1行で記し、message は日本語で1行に具体的に記す。message は正本としてそのまま記録される。finding がない場合は `FINDING` 行を記さない。",
  "plan.finish.check":
    "4. すべての viewpoint marker、0-4 の level、level 3 以下の finding、severity と非空 message が揃っていることを確認する。",
  "plan.finish.criteria":
    "5. 完了条件は `[DONE_CRITERIA]` と `[END DONE_CRITERIA]` で囲んだブロックを1回だけ置き、列挙されたすべての条件 ID を1行ずつ `<ID>: satisfied` または `<ID>: unsatisfied: <不足内容>` の形で申告する。列挙にない ID を追加せず、ID を省略しない。",
  "plan.format.basis": "根拠を自由形式で記述する。",
  "plan.format.finding":
    "FINDING <severity> line=<line>: level 3 以下の場合だけ、具体的な修正理由を1行で記述する。",
  "plan.format.quote": "QUOTE: <対象の行から写した短い引用>",
  "plan.format.criterion": "{id}: <satisfied|unsatisfied>: 不足内容を1行で記述する。",
  "plan.abort.embedded":
    "- plan に評価対象、参考資料、または良い実例の埋め込み内容が欠けている場合は、内容を推測せず異常終了する。",
  "plan.abort.unreadable":
    "- 評価対象、参考資料、または良い実例を読み取れない場合は、内容を推測せず異常終了する。",
  "plan.abort.rubric":
    "- rubric または viewpoint に不足があり、全項目を判定できない場合は異常終了する。",
  "plan.abort.declare":
    "- すべての viewpoint の level と finding を申告できない場合は異常終了する。",
  "plan.abort.criteria": "- 列挙された完了条件のいずれかを判定できない場合は異常終了する。",
  "reporter.intro":
    "この plan は grade pipeline の reporter stage 用である。既定の pipeline は reporter を起動せず、`grade apply` が executor の marker から GradeSubmission を機械的に生成する。この plan は LLM reporter を明示指定して書き写しの精度を比較・検証する場合にだけ使う。executor の最終応答が `<grade_executor_output>` としてこの plan と一緒に渡される。評価やファイル読み取りは行わず、申告済みの判定を GradeSubmission JSON へ忠実に構造化する。",
  "reporter.task":
    "executor が申告した全 viewpoint の level と finding を、追加・省略・変更せず GradeSubmission JSON へ写す。",
  "reporter.steps.read":
    "1. `<grade_executor_output>` の `[VIEWPOINT <id>]` ごとに `LEVEL` とすべての `FINDING` を読み取る。対象文書や参考資料は読まない。",
  "reporter.steps.copy":
    "2. level、severity、line、message を executor の申告どおりにコピーする。`QUOTE: <引用>` は直前の finding の `quote` に一字一句コピーし、`CAUSE: <JSON>` は直前の finding の `cause` に構造を保ってコピーする。どちらも省略時は足さない。message の要約、言い換え、校正を行わない。",
  "reporter.steps.findings":
    "3. executor が述べていない finding を追加せず、述べた finding を省略しない。finding の `id` は出力しない。",
  "reporter.steps.caps":
    "4. finding の severity により viewpoint の level に上限がある（`blocker` は上限 0、`major` は上限 2、`minor` は上限 3）。executor の申告が上限を超えていても level は申告どおりにコピーし、補正は `grade apply` に委ねる。marker 欠落など、それ以外の GradeSubmission 契約違反は推測で補わず異常終了する。",
  "reporter.steps.criteria":
    "5. `[DONE_CRITERIA]` ブロックの各行を `done_criteria` へ写す。`id` と `status`（`satisfied` / `unsatisfied`）は申告どおりにコピーし、`unsatisfied` に続く不足内容は `reason` へ一字一句コピーする。条件の追加・省略・判定変更を行わない。",
  "reporter.finish.facts": "1. facts である `rubric` と `path` を次のテンプレートから変更しない。",
  "reporter.finish.match":
    "2. すべての agent viewpoint が1回ずつあり、level と finding が executor の申告と一致することを確認する。",
  "reporter.finish.criteria":
    "3. `done_criteria` の各要素が executor の申告した ID と status に一致することを確認する。",
  "reporter.finish.output":
    "{number}. 正常終了時の最終応答は GradeSubmission JSON オブジェクト1個だけとする。前置き、要約、Markdown コードフェンスを含めない。",
  "reporter.abort.input":
    "- `<grade_executor_output>` が渡されていない、または marker 契約を解析できない場合は異常終了する。",
  "reporter.abort.change":
    "- level の下方向補正を除き、executor の申告を変更しなければ GradeSubmission の契約を満たせない場合は異常終了する。",
  "plan.headings.task": "## 1. このタスクで行うこと",
  "plan.headings.items": "## 2. 対象項目",
  "plan.headings.steps": "## 3. 進め方",
  "plan.headings.finish": "## 4. 完了手順",
  "plan.headings.abort": "## 5. 異常終了の条件",
  "plan.target": "- `評価対象`: `{path}`",

  "prune.found":
    "grade prune: 消せる記録 {count} 件、残す記録 {kept} 件。消すには一覧を確かめてから --yes を付けてください",
  "prune.removed": "grade prune: 記録を {count} 件消しました（残した記録 {kept} 件）",
} as const;
