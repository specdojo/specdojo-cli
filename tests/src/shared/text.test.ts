import { describe, expect, it } from "vitest";
import {
  encloseBareHttpUrls,
  escapeMarkdownInline,
  escapeMarkdownTableCell,
  escapeRegExp,
  redactSensitiveText,
  trimCodeSpanPadding,
  unescapeBackticksWhenUniform,
  unescapeMarkdownCell,
} from "../../../src/shared/text.js";
import { sensitiveTextCases } from "../../fixtures/sensitive-text.js";

describe("escapeRegExp", () => {
  it("makes regex metacharacters match literally", () => {
    const pattern = new RegExp(`^${escapeRegExp("a.b+c")}$`);

    expect(pattern.test("a.b+c")).toBe(true);
    expect(pattern.test("aXbbc")).toBe(false);
  });
});

describe("escapeMarkdownTableCell", () => {
  it("escapes a trailing backslash so it cannot swallow the column separator", () => {
    expect(escapeMarkdownTableCell("path\\")).toBe("path\\\\");
  });

  it("escapes the backslash before the pipe in a cell containing a backslash-pipe", () => {
    expect(escapeMarkdownTableCell("a\\|b")).toBe("a\\\\\\|b");
  });

  it("escapes a plain pipe", () => {
    expect(escapeMarkdownTableCell("a|b")).toBe("a\\|b");
  });
});

// Check exact output so even a surviving suffix or a second occurrence is a failure.
describe("redactSensitiveText", () => {
  it.each(sensitiveTextCases)(
    "removes the entire $kind value at every occurrence",
    ({ secret }) => {
      const result = redactSensitiveText(`before ${secret}\nafter ${secret}`);
      expect(result).toBe("before [REDACTED]\nafter [REDACTED]");
      expect(result).not.toContain(secret);
      expect(redactSensitiveText(result)).toBe(result);
    },
  );

  it.each([
    "PRIVATE KEY",
    "RSA PRIVATE KEY",
    "EC PRIVATE KEY",
    "OPENSSH PRIVATE KEY",
    "ENCRYPTED PRIVATE KEY",
  ])("removes the complete %s PEM block, including serialized newlines", (label) => {
    for (const newline of ["\n", "\r\n", "\\n"]) {
      const secret = `-----BEGIN ${label}-----${newline}synthetic-body${newline}-----END ${label}-----`;
      expect(redactSensitiveText(`before\n${secret}\nafter`)).toBe("before\n[REDACTED]\nafter");
    }
  });

  it.each([
    [
      "https://synthetic-user:synthetic-pass@example.invalid/path?q=1",
      "https://[REDACTED]@example.invalid/path?q=1",
    ],
    ["postgres://user:p%40ss@example.invalid/db", "postgres://[REDACTED]@example.invalid/db"],
    ["ssh://user@example.invalid/repo", "ssh://[REDACTED]@example.invalid/repo"],
    ["Bearer abc.def-ghi", "Bearer [REDACTED]"],
    ["api_key=synthetic-value; done", "api_key=[REDACTED]; done"],
    ["access-token: synthetic-value", "access-token: [REDACTED]"],
    ['{"password":"synthetic value with spaces","ok":true}', '{"password":"[REDACTED]","ok":true}'],
    ["passwd='synthetic value'", "passwd='[REDACTED]'"],
    ['secret="synthetic \\"quoted\\" value"', 'secret="[REDACTED]"'],
    ["Authorization: Bearer abc.def.ghi", "Authorization: [REDACTED]"],
    ["DB_PASSWORD=synthetic-value", "DB_PASSWORD=[REDACTED]"],
    ["client_secret: synthetic-value", "client_secret: [REDACTED]"],
    ["AWS_SECRET_ACCESS_KEY=synthetic/value+1", "AWS_SECRET_ACCESS_KEY=[REDACTED]"],
    ['{"db_password":"synthetic value"}', '{"db_password":"[REDACTED]"}'],
    ["DJANGO_SECRET_KEY='synthetic value'", "DJANGO_SECRET_KEY='[REDACTED]'"],
    ["OPENAI_API_KEY=synthetic-value", "OPENAI_API_KEY=[REDACTED]"],
    ["my_access_token=synthetic-value", "my_access_token=[REDACTED]"],
    ["token: synthetic-value", "token: [REDACTED]"],
    ["GITHUB_TOKEN=synthetic-value; done", "GITHUB_TOKEN=[REDACTED]; done"],
    ['{"refresh_token": "synthetic-value"}', '{"refresh_token": "[REDACTED]"}'],
    [
      "//registry.example.invalid/:_authToken=synthetic",
      "//registry.example.invalid/:_authToken=[REDACTED]",
    ],
    // The lease exception covers only the bare "token" field, not other names or lengths.
    ['"api_token": "0123456789ab"', '"api_token": "[REDACTED]"'],
    ['"token": "0123456789abc"', '"token": "[REDACTED]"'],
    // A placeholder with trailing text may still hold a value.
    ["password=<x>synthetic", "password=[REDACTED]"],
  ])("redacts %s", (input, expected) => {
    expect(redactSensitiveText(input)).toBe(expected);
    expect(redactSensitiveText(expected)).toBe(expected);
  });

  it.each([
    "task-judgement risk-assessment mask-test sk-short",
    "https://example.invalid/path?q=ordinary#section",
    "mailto:team@example.invalid",
    "AKIA" + "A".repeat(15),
    "AKIA" + "A".repeat(17),
    "AIza" + "A".repeat(34),
    "AIza" + "A".repeat(36),
    "prefixAKIA" + "A".repeat(16),
    "-----BEGIN PUBLIC KEY-----\npublic-body\n-----END PUBLIC KEY-----",
    "password=[REDACTED] api_key=[REDACTED]",
    "DB_PASSWORD=[REDACTED] GITHUB_TOKEN=[REDACTED]",
    "DB_PASSWORD=${DB_PASSWORD} client_secret: <value> AWS_SECRET_ACCESS_KEY=... password=***",
    'client_secret: "${{ secrets.CLIENT_SECRET }}"',
    "GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}",
    "id-token: write max_tokens: 100000000 token_count=123456789",
    "secret_name: synthetic-value password_file=/run/synthetic require_auth: true",
    "token: string token = createToken(value) token = process.env.SYNTHETIC token: undefined",
    "token: 認証に使う文字列を渡す",
    '"lock_token": "12345-0123456789abcdef"',
    '"token": "0123456789ab"',
  ])("keeps non-secrets and already redacted text: %s", (input) => {
    expect(redactSensitiveText(input)).toBe(input);
  });

  const ESC = String.fromCharCode(0x1b);
  const BEL = String.fromCharCode(0x07);
  const CONTROL_SEQUENCES = [
    ["SGR", `${ESC}[1;32m`],
    ["SGR with colon parameters", `${ESC}[38:2::255:0:0m`],
    ["8-bit CSI", `${String.fromCharCode(0x9b)}31m`],
    ["erase line", `${ESC}[2K`],
    ["erase characters", `${ESC}[5X`],
    ["cursor column", `${ESC}[10G`],
    ["private mode", `${ESC}[?25l`],
    ["key mode", `${ESC}[>4;2m`],
    ["cursor style", `${ESC}[2 q`],
    ["window title", `${ESC}]0;title${BEL}`],
    ["hyperlink", `${ESC}]8;;https://example.invalid/a${ESC}\\`],
    ["character set", `${ESC}(B`],
    ["save cursor", `${ESC}7`],
    ["NUL", String.fromCharCode(0)],
    ["written SGR", "\\u001b[1;32m"],
  ] as const;

  it.each(CONTROL_SEQUENCES)(
    "redacts a value next to or split by a sequence: %s",
    (_name, code) => {
      for (const { secret } of sensitiveTextCases) {
        const middle = Math.floor(secret.length / 2);
        const split = `${secret.slice(0, middle)}${code}${secret.slice(middle)}`;
        expect(redactSensitiveText(`before ${code}${secret}${code} after`)).toBe(
          "before [REDACTED] after",
        );
        expect(redactSensitiveText(`before ${split} after`)).toBe("before [REDACTED] after");
        expect(redactSensitiveText(`label${code}${secret}`)).toBe("label [REDACTED]");
      }
      expect(redactSensitiveText(`pass${code}word=${code}synthetic-value`)).toBe(
        "password=[REDACTED]",
      );
    },
  );

  it("removes only the control sequences from other text", () => {
    expect(redactSensitiveText(`${ESC}[31mFAIL${ESC}[0m a.ts\r\n\t日本語 ✓`)).toBe(
      "FAIL a.ts\r\n\t日本語 ✓",
    );
    expect(redactSensitiveText('const red = "\\u001b[31m";')).toBe('const red = "\\u001b[31m";');
  });

  const label = "RSA PRIVATE KEY";
  const body = "Q".repeat(64);

  it.each([
    ["\n", ""],
    ["\r\n", ""],
    ["\\n", ""],
    ["\n", "| "],
  ])("redacts a private key cut before its end (newline %j, prefix %j)", (newline, prefix) => {
    const cut = `${prefix}-----BEGIN ${label}-----${newline}${prefix}${body}${newline}${prefix}QQQ`;
    const result = redactSensitiveText(`before\n${cut}`);

    expect(result).toBe(`before\n${prefix}[REDACTED]`);
    expect(redactSensitiveText(result)).toBe(result);
  });

  it("keeps the output after the part the runner omitted", () => {
    expect(
      redactSensitiveText(
        `-----BEGIN ${label}-----\n${body}\n… 120 bytes omitted …\nTests 1 failed\n`,
      ),
    ).toBe("[REDACTED]\n… 120 bytes omitted …\nTests 1 failed\n");
  });

  it("redacts a private key cut before its beginning", () => {
    expect(
      redactSensitiveText(`log line: ok\nQQQQ\n${body}\nQQ==\n-----END ${label}-----\nafter`),
    ).toBe("log line: ok\n[REDACTED]\nafter");
    expect(redactSensitiveText(`…${body}\n-----END ${label}-----`)).toBe("…[REDACTED]");
  });

  it("keeps text that only mentions the private key markers", () => {
    for (const text of [
      `\`-----BEGIN ${label}-----\` で始まる行を探す\n次の行`,
      `\`-----END ${label}-----\` で終わる行を探す\n次の行`,
      `if (text.includes("-----BEGIN ${label}-----")) return;\nnext();`,
      `done\n-----END ${label}-----`,
    ]) {
      expect(redactSensitiveText(text)).toBe(text);
    }
  });

  it("handles long output in linear time", () => {
    const text = `${"word\n".repeat(200_000)}${"x".repeat(200_000)} ${ESC.repeat(100_000)}`;
    const started = performance.now();
    redactSensitiveText(text);
    expect(performance.now() - started).toBeLessThan(5_000);
  });
});

describe("unescapeBackticksWhenUniform", () => {
  it("restores backticks when every backtick is escaped", () => {
    const actual = unescapeBackticksWhenUniform("\\`npm test\\` を実行した");

    expect(actual).toBe("`npm test` を実行した");
  });

  it("keeps text unchanged when a bare backtick is mixed in", () => {
    const text = "`a\\` と \\`b\\`";

    expect(unescapeBackticksWhenUniform(text)).toBe(text);
  });

  it("keeps text without escaped backticks unchanged", () => {
    expect(unescapeBackticksWhenUniform("`code` のまま")).toBe("`code` のまま");
  });
});

describe("unescapeMarkdownCell", () => {
  it("restores underscores, asterisks and pipes escaped for a table cell", () => {
    const actual = unescapeMarkdownCell("frontend\\_test\\_note.md と a\\*b と c\\|d");

    expect(actual).toBe("frontend_test_note.md と a*b と c|d");
  });

  it("keeps a title without escapes unchanged", () => {
    expect(unescapeMarkdownCell("docs/test_note.md")).toBe("docs/test_note.md");
  });
});

describe("encloseBareHttpUrls", () => {
  it("wraps a bare URL in an autolink and leaves the trailing punctuation outside", () => {
    expect(encloseBareHttpUrls("出典は https://docs.fly.io/docs/apps/ を見た。")).toBe(
      "出典は <https://docs.fly.io/docs/apps/> を見た。",
    );
    expect(encloseBareHttpUrls("see https://example.com/a.")).toBe("see <https://example.com/a>.");
  });

  it("keeps URLs already in an autolink, a code span, or a Markdown link", () => {
    const text = "<https://a.example/> と `https://b.example/` と [c](https://c.example/)";

    expect(encloseBareHttpUrls(text)).toBe(text);
  });

  it("returns the same text when applied twice", () => {
    const once = encloseBareHttpUrls("https://example.com/x");

    expect(encloseBareHttpUrls(once)).toBe(once);
  });
});

describe("trimCodeSpanPadding", () => {
  it("removes spaces at the start and end of a code span", () => {
    expect(trimCodeSpanPadding("区切りを `, ` と ` a ` にした。")).toBe(
      "区切りを `,` と `a` にした。",
    );
  });

  it("keeps a code span that contains only spaces", () => {
    expect(trimCodeSpanPadding("空白 `  ` を使う")).toBe("空白 `  ` を使う");
  });
});

describe("escapeMarkdownInline with autolinks", () => {
  it("does not wrap an autolink that contains an underscore in a code span", () => {
    expect(escapeMarkdownInline("<https://example.com/a_b> と a_b")).toBe(
      "<https://example.com/a_b> と `a_b`",
    );
  });
});
