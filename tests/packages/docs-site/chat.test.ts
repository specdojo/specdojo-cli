import * as docsChat from "../../../packages/docs-site/src/chat.js";
import { describeChatRenderer } from "../../helpers/chat-renderer-suite.js";

// VS Code 拡張のレンダラーとの一致は、両者が同じ fixture の期待出力と一致することで確かめる
// （拡張側は packages/vscode-specdojo/test/chat.test.ts で、fixture の写しと突き合わせる）。
describeChatRenderer("docs-site", docsChat, (md) => {
  const defaultFence = md.renderer.rules.fence;
  md.renderer.rules.fence = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const info = (token.info || "").trim();
    if (docsChat.isChatFence(info)) return docsChat.renderChat(token.content, info);
    return defaultFence(tokens, idx, options, env, self);
  };
});
