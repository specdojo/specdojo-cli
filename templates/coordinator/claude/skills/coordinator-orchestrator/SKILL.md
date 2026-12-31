---
name: coordinator-orchestrator
description: 複数の project の登録簿をまとめて読み、1 日分の実行計画の案を作って利用者の承認を求め、承認された項目にだけ autopilot を付ける統括オーケストレーターの手順。統括の project（_PROJECT_ID_）で動くときに使う。 Use when acting as the coordinator orchestrator across several SpecDojo projects. Collects their registers, drafts a one-day execution plan, waits for the user's approval, and grants autopilot only to approved items.
---

# 統括オーケストレーター（coordinator-orchestrator）

このファイルは Claude Code 用の入口である。手順の本文は持たない。

最初に、リポジトリの根の `.agents/skills/coordinator-orchestrator/SKILL.md` を Read で全部読み、その手順に従う。読む前に作業を始めない。読めない場合は作業を始めず、利用者に伝える。
