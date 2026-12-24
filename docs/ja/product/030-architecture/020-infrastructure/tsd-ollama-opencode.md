---
specdojo:
  id: tsd-ollama-opencode
  type: architecture
  status: draft
  rulebook: specdojo:tsd-rulebook
  part_of:
    - tsd-index
  based_on:
    - tsd-ollama
---

# Ollama の opencode 接続定義

本書では、[[tsd-ollama]] の複数モデル構成を前提に、opencode 側の設定方法を定義する。

採用技術の一覧と、版・利用条件（ライセンス）の扱いは [[tsd-index|SpecDojo 技術スタック定義]] を正とする。テスト・CI/CD は本書の対象外とする。

## 1. 位置付け

本構成は、Host Mac 上で動く Ollama を devcontainer 内の opencode から利用するための接続定義である。Ollama は OpenAI互換の `/v1/*` API を提供しており、SpecDojo の opencode 連携では `opencode.json` の custom provider 方式に合わせて OpenAI互換 API を標準とする。

## 2. 前提条件

事前に [[tsd-ollama]] の手順で、Host Mac 上の Ollama の起動と、利用するモデルの取得・派生モデルの作成が完了していることを前提とする。

devcontainer 内から Host Mac に接続するため、接続先は `localhost` ではなく `host.docker.internal` を使う。まず、devcontainer のターミナルで疎通確認する。

```bash
curl http://host.docker.internal:11434/v1/models
```

`data` 配列に、`opencode.json` の `models` に書いたモデルが含まれていればよい。モデルが見えない場合は、Host Mac 側で `ollama list` を実行してモデルが存在することを確認する。

## 3. 接続方式

opencode では、`opencode.json` の custom provider を使って接続先を明示する。これにより、OpenAI 本家 API とローカル Ollama endpoint を役割分離できる。`OLLAMA_HOST` 環境変数は `ollama` CLI 向けであり、opencode の接続には使わない。

## 4. `opencode.json` 設定

### 4.1. provider 追加方針

既存の provider を置き換えるのではなく、`ollama-local` を追加して併存させる。既定のモデルは `model` で、agent ごとのモデルは `.specdojo/agent-members.yaml` の `model` で選ぶ。

`baseURL` は OpenAI互換 API のルートである `http://host.docker.internal:11434/v1` を指定する。Chat Completions の個別 URL である `/v1/chat/completions` を直接書かない。

### 4.2. 設定例

設定の正本は、リポジトリルートの `opencode.json` である。次は `ollama-local` の要点の抜粋で、登録するモデルの全件は正本を参照する。

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "provider": {
    "ollama-local": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "Ollama Local",
      "options": {
        "baseURL": "http://host.docker.internal:11434/v1",
        // 正本にある apiKey は、ダミーの値のため省略した（後述）
      },
      "models": {
        "qwen3.8:27b-mlx-work-64k": {
          "name": "Qwen3.8 27B-MLX Work (64k)",
        },
        "gemma4:e4b-mlx": {
          "name": "Gemma 4 E4B-MLX",
        },
      },
    },
  },
  "model": "ollama-local/qwen3.8:27b-mlx-work-64k",
}
```

正本の `options` の `apiKey` には、固定の文字列 `not-needed` を入れている。これは認証情報ではなく、認証を持たない Ollama に対して SDK の API key の項目を埋めるためのダミーである。Ollama は値を検証しない。`@ai-sdk/openai-compatible` ではこの項目は省略でき（2026-12-22 に公開元のソースで確認）、値があるときだけ `Authorization` ヘッダーが付く。設定例に値を書かないのは、引用した実行記録が commit 前の秘密の検査（`evidence-secret-scan`）で止まるのを避けるためである。

expert 用の agent 定義は、同じモデルタグに `reasoningEffort: high` を指定して thinking を有効化する。ただし遅くなるだけで中身が良くならなかったため、これを使う member は名簿で無効にしている（[[prj-0001:pjr-0zas-local-llm-consolidation]]）。

## 5. 接続確認

設定後は、まず API 側が応答することを確認する。確認には軽量モデルを使い、初回ロード時間を抑える。

```bash
curl http://host.docker.internal:11434/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "gemma4:e4b-mlx",
    "messages": [
      {"role": "user", "content": "短く疎通確認してください。"}
    ],
    "max_tokens": 32,
    "reasoning_effort": "none",
    "stream": false
  }'
```

期待する結果は、`finish_reason` が `stop` になり、`content` に短い本文が返ることである。Gemma 4 E4B は考える過程（reasoning）の生成にも出力枠を使うため、`reasoning_effort` を付けないと、その過程だけで上限に達して `finish_reason` が `length` になり、`content` が空になりうる（派生モデル `gemma4:e4b-mlx-light-8k` を使い、母艦の Ollama で確認済み）。`"think": false` ではこの思考は止まらなかったため、`"reasoning_effort": "none"` を用いる。

次に、opencode 側から同じモデルを呼び出す。

```bash
opencode run --model ollama-local/gemma4:e4b-mlx "短く疎通確認してください。"
```

短い本文が返れば、provider 設定まで確認できている。失敗時は、まず `curl` の疎通確認に戻る。`curl` が通らない状態で opencode 側だけを調べても切り分けにならない。

## 6. 運用上の注意

### 6.1. model 名の整合

`opencode.json` の `models` キーは、`ollama list` に出るモデル名と一致させる。一致しない場合は Chat Completions リクエストがエラーになる。モデルの名前を替えるときは、`opencode.json`、`.specdojo/agent-members.yaml` の `model`、`.opencode/agents/` の定義のうち `model` を持つもの（orchestrator と translator）、[[sysd-opencode-agent-settings]] を合わせて更新する。

### 6.2. モデルの使い分けと同時実行

作業ごとのモデルは [[tsd-ollama]] の「Ollamaモデルの選定」に従い、member の名前で選ぶ。thinking 用の派生モデルタグは作成しない。

`.specdojo/exec-defaults.yaml` の `opencode` の `max_concurrency: 1` を維持し、Qwen と Gemma が同時に推論しないようにする。使い終えたモデルは保持時間の間メモリに残るため、続けて別のモデルを使うと 2 つがロードされた状態になる。上限と保持時間は [[tsd-ollama]] の「メモリ安定化設定」を正とする。

### 6.3. 疎通確認は短い非 stream リクエストから始める

初回確認では、短いプロンプトと小さい `max_tokens` を使い、`stream: false` を明示する。長い履歴や大きい `max_tokens` のまま opencode から実行すると、初回トークンまでの待ち時間が長くなり、Ollama 側の問題を切り分けにくくなる。

### 6.4. Ollama の起動確認

devcontainer からの接続がタイムアウトになる場合は、Host Mac 側で Ollama が停止している可能性がある。[[tsd-ollama]] の「devcontainerからの疎通確認」にある確認項目に従う。

## 7. 参照

- [[tsd-ollama]]
- [[sysd-opencode-agent-settings]]
