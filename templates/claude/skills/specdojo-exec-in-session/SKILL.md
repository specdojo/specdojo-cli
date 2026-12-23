---
name: specdojo-exec-in-session
description: SpecDojo の登録簿の項目を、runner（exec run）に渡さず、いまの会話の agent が自分で、または subagent で実装する手順。利用者が実装者にオーケストレーターを指定したとき、または executor が書けない保護された設定を変えるときに使う。worktree と feature ブランチの作成から、検査・保護された設定の確認・commit・承認後の merge・片付けまでを扱う。 Use when the user names the orchestrator as the implementer of a SpecDojo register item, or when protected settings that an executor cannot write must change. Implements the item in this conversation or with a subagent instead of exec run, from the worktree and feature branch to checks, commit, approved merge, and cleanup.
---

# SpecDojo の項目を会話の中で実行する

このファイルは Claude Code 用の入口である。手順の本文は持たない。

最初に、リポジトリの根の `.agents/skills/specdojo-exec-in-session/SKILL.md` を Read で全部読み、その手順に従う。読む前に作業を始めない。読めない場合は作業を始めず、利用者に伝える。
