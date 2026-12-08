import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

// docs-site と VS Code 拡張は chat 記法のレンダラーを別々に持つ（PJR-AV74）。分けた後も同じ振る舞いを
// 保つため、両者の一致は fixture の期待出力との一致で確かめる。この helper は docs-site のテストが使い、
// 拡張のテストは packages/vscode-specdojo/test/chat.test.ts に fixture の写しで持つ（写しの一致は tests/repo/vscode-fixture-sync.test.ts）。

export interface ChatMessage {
  speaker: string;
  side: "user" | "bot";
  lines: string[];
}

export interface ChatRenderer {
  isChatFence(info: string): boolean;
  parseChatMessages(code: string): ChatMessage[];
  renderChat(code: string, info?: string): string;
  resolveSpeakerSide(speaker: string): "user" | "bot";
}

type FenceRule = (
  tokens: { info: string; content: string }[],
  idx: number,
  options: unknown,
  env: unknown,
  self: unknown,
) => string;

export interface ChatMarkdownIt {
  renderer: { rules: { fence: FenceRule } };
  render: (markdown: string) => string;
}

interface ParityFixture {
  infos: string[];
  cases: Array<{ code: string; messages: ChatMessage[]; html: Record<string, string> }>;
}

// markdown-it と Vue のコンパイラは docs-site の依存を使う。
const require = createRequire(new URL("../../packages/docs-site/package.json", import.meta.url));
const MarkdownIt = require("markdown-it") as new () => ChatMarkdownIt;
const { compile } = require("@vue/compiler-dom") as {
  compile: (source: string, options: { mode: "module" }) => { code: string };
};

const parity = JSON.parse(
  readFileSync(new URL("../fixtures/chat/renderer-parity.json", import.meta.url), "utf8"),
) as ParityFixture;

export function describeChatRenderer(
  target: string,
  renderer: ChatRenderer,
  installFence: (md: ChatMarkdownIt) => void,
): void {
  const { isChatFence, parseChatMessages, renderChat, resolveSpeakerSide } = renderer;

  describe(`${target} chat renderer`, () => {
    describe("parity fixture", () => {
      it.each(parity.cases.map((entry, index) => [index, entry] as const))(
        "parses and renders case %i exactly as the shared fixture",
        (_index, entry) => {
          expect(parseChatMessages(entry.code)).toEqual(entry.messages);
          for (const info of parity.infos)
            expect(renderChat(entry.code, info)).toBe(entry.html[info]);
        },
      );
    });

    describe("resolveSpeakerSide", () => {
      it("recognizes standard user keywords as user side", () => {
        for (const speaker of [
          "あなた",
          "利用者",
          "ユーザー",
          "ユーザ",
          "user",
          "User",
          "YOU",
          "human",
          "client",
        ]) {
          expect(resolveSpeakerSide(speaker)).toBe("user");
        }
      });

      it("treats orchestrator and other arbitrary speakers as bot side", () => {
        for (const speaker of [
          "オーケストレーター",
          "orchestrator",
          "AI",
          "sol-executor",
          "BA",
          "レビュー担当",
        ]) {
          expect(resolveSpeakerSide(speaker)).toBe("bot");
        }
      });
    });

    describe("parseChatMessages", () => {
      it("ignores empty and whitespace-only lines without ending a continuation", () => {
        const code =
          "\r\n \t\r\nあなた: 最初\r\n\r\n  続き: 内容\r\n  \t\r\n    さらに続き\r\n\r\n\r\nAI: 次\r\n\r\n";
        expect(parseChatMessages(code)).toEqual([
          { speaker: "あなた", side: "user", lines: ["最初", "  続き: 内容", "    さらに続き"] },
          { speaker: "AI", side: "bot", lines: ["次"] },
        ]);
        expect(parseChatMessages("\n \t\n")).toEqual([]);
        expect(parseChatMessages("あなた:\n\nAI: 次")[0].lines).toEqual([]);
      });

      it("parses alternating dialogue and keeps indentation of continuation lines", () => {
        const code = [
          "あなた: 導入ができました。",
          "オーケストレーター: 初期化を確認しました。",
          "  ・項目 1: 詳細",
          "  ・項目 2: `specdojo.config.json`",
          "あなた: はい、お願いします。",
        ].join("\n");

        expect(parseChatMessages(code)).toEqual([
          { speaker: "あなた", side: "user", lines: ["導入ができました。"] },
          {
            speaker: "オーケストレーター",
            side: "bot",
            lines: [
              "初期化を確認しました。",
              "  ・項目 1: 詳細",
              "  ・項目 2: `specdojo.config.json`",
            ],
          },
          { speaker: "あなた", side: "user", lines: ["はい、お願いします。"] },
        ]);
      });

      it("handles full-width colon and fallback when starting without speaker", () => {
        const messages = parseChatMessages("最初の案内文\nあなた：了解しました。");

        expect(messages).toEqual([
          { speaker: "オーケストレーター", side: "bot", lines: ["最初の案内文"] },
          { speaker: "あなた", side: "user", lines: ["了解しました。"] },
        ]);
      });
    });

    it.each(["chat", "chat tui"])(
      "renders identical messages with or without blank separators in %s",
      (info) => {
        const compact = "あなた: `command`\n  続き\n    箇条書き: 内容\nAI: 完了";
        const spaced = "\nあなた: `command`\n\n  続き\n  \n    箇条書き: 内容\n\nAI: 完了\n";
        expect(renderChat(spaced, info)).toBe(renderChat(compact, info));
      },
    );

    describe("renderChat - bubble mode", () => {
      it("renders bubble layout with avatars and formatted inline code", () => {
        const code = [
          "あなた: 設定を確認したいです。",
          "オーケストレーター: `specdojo.config.json` の設定内容です:",
          "  ・<task-id> を指定してください",
        ].join("\n");

        const html = renderChat(code, "chat");

        expect(html).toContain('class="specdojo-chat specdojo-chat-bubble"');
        expect(html).toContain("chat-item chat-item-user");
        expect(html).toContain("chat-item chat-item-bot");
        expect(html).toContain("chat-avatar");
        expect(html).toContain('<span class="chat-name">あなた</span>');
        expect(html).toContain('<span class="chat-name">オーケストレーター</span>');
        expect(html).toContain("<code>specdojo.config.json</code>");
        expect(html).toContain("&lt;task-id&gt;");
        expect(html).toContain("  ・&lt;task-id&gt; を指定してください");
      });
    });

    describe("renderChat - TUI mode", () => {
      it("renders TUI layout with > prompt for user and ● prompt for bot", () => {
        const code = [
          "あなた: 実行してください。",
          "オーケストレーター: コマンドを実行しました:",
          "  完了: `done`",
        ].join("\n");

        const html = renderChat(code, "chat tui");

        expect(html).toContain('class="specdojo-chat specdojo-chat-tui"');
        expect(html).toContain("chat-tui-item chat-tui-user");
        expect(html).toContain("chat-tui-item chat-tui-bot");
        expect(html).toContain(
          'class="chat-tui-marker chat-tui-marker-user" aria-hidden="true">&gt;</span>',
        );
        expect(html).toContain(
          'class="chat-tui-marker chat-tui-marker-bot" aria-hidden="true">●</span>',
        );
        expect(html).toContain('<span class="chat-tui-speaker">あなた:</span>');
        expect(html).toContain('<span class="chat-tui-speaker">オーケストレーター:</span>');
        expect(html).toContain("  完了: <code>done</code>");
        expect(html).toContain('<pre class="chat-tui-item chat-tui-user"><span');
        expect(html).not.toContain('chat-tui-user">\n');
      });

      it("recognizes case-insensitive 'tui' modifier with whitespace", () => {
        expect(renderChat("あなた: テスト", "chat   TUI  ")).toContain("specdojo-chat-tui");
      });
    });

    it.each(["chat", "chat tui"])("keeps HTML and Vue expressions literal in %s", (info) => {
      const html = renderChat(
        'あなた: <script>alert("x")</script> & {{ secret }}\nレビュー<img>: `<img onerror="x">`',
        info,
      );
      expect(html).toContain(" v-pre>");
      expect(html).toContain(
        "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; {{ secret }}",
      );
      expect(html).toContain("レビュー&lt;img&gt;");
      expect(html).toContain("<code>&lt;img onerror=&quot;x&quot;&gt;</code>");
      expect(html).not.toContain("<script>");
      expect(html).not.toContain("<img");
    });

    it.each(["chat", "chat tui"])(
      "preserves continuation whitespace through Vue compilation in %s",
      (info) => {
        const code = "あなた: 一行目\n  続き\n    ・項目\nオーケストレーター: {{ secret }}";
        const compiled = compile(renderChat(code, info), { mode: "module" }).code;
        expect(compiled).toContain(JSON.stringify("一行目\n  続き\n    ・項目"));
        expect(compiled).toContain("{{ secret }}");
        expect(compiled).not.toContain("_ctx.secret");
      },
    );

    describe("isChatFence", () => {
      it("correctly identifies chat language blocks and ignores other languages", () => {
        for (const info of ["chat", "chat tui", "chat bubble", "  chat  tui "]) {
          expect(isChatFence(info)).toBe(true);
        }
        for (const info of ["text", "typescript", "bash", "mermaid", "chatbot", ""]) {
          expect(isChatFence(info)).toBe(false);
        }
      });
    });

    describe("markdown-it fence integration", () => {
      it("intercepts only chat code blocks and preserves default fence for other languages", () => {
        const md = new MarkdownIt();
        installFence(md);

        const output = md.render(
          [
            "```text",
            "plain text block",
            "```",
            "",
            "```chat",
            "あなた: こんにちは",
            "",
            "オーケストレーター: はい、何か御用ですか？",
            "  続き: `command`",
            "```",
            "",
            "```chat tui",
            "USER: 実行",
            "",
            "AI: 完了",
            "```",
            "",
            "```typescript",
            "const answer: number = 42;",
            "```",
          ].join("\n"),
        );

        expect(output).toContain("<pre><code");
        expect(output).toContain("plain text block");
        expect(output).toContain('class="specdojo-chat specdojo-chat-bubble"');
        expect(output).toContain("こんにちは");
        expect(output).toContain("何か御用ですか？");
        expect(output).toContain("  続き: <code>command</code>");
        expect(output).toContain('class="specdojo-chat specdojo-chat-tui"');
        expect(output).toContain('aria-hidden="true">&gt;</span>');
        expect(output).toContain('aria-hidden="true">●</span>');
        expect(output).toContain('class="language-typescript"');
        expect(output).toContain("const answer: number = 42;");
      });
    });
  });
}
