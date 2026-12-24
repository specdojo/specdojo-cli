---
name: specdojo-exec-recover
description: SpecDojo の exec run が waiting や失敗で止まったとき、または別の agent が claim したまま止まったときに、原因を読み分けて再開する手順。rate limit、親の検証の失敗、負荷による時間切れ、統合での衝突、保護された設定への変更、commit の hook の失敗、統合済みの run、残った claim を扱う。 Use when a SpecDojo exec run has stopped in waiting or failed, or when a claim is left behind by another agent. Identifies the cause (rate limit, failed validation, timeout, merge conflict, protected settings, commit hook) and resumes the run.
---

# SpecDojo の run が止まったときに再開する

このファイルは Claude Code 用の入口である。手順の本文は持たない。

最初に、リポジトリの根の `.agents/skills/specdojo-exec-recover/SKILL.md` を Read で全部読み、その手順に従う。読む前に作業を始めない。読めない場合は作業を始めず、利用者に伝える。
