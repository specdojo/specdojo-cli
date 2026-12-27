// 個票のファイル名（`pjr-xxxx-<topic>.md`）が agent の読み取りの拒否に当たらないかを調べる
// （PJR-7F1M）。起票・topic の変更・exec run の起動の前に使う。
import { join, relative } from "node:path";

import { describeReadDeny, findAgentReadDeny, type ReadDeny } from "../shared/agent-read-deny.js";

export type TicketName = {
  /** 許可設定を読むリポジトリ。 */
  settingsRoot: string;
  /** 個票を置くリポジトリ（同期の作業場所では settingsRoot と異なる）。 */
  ticketRoot: string;
  registerPath: string;
  id: string;
};

function topicDeny(name: TicketName, topic: string): ReadDeny | undefined {
  const file = join(name.registerPath, `${name.id.toLowerCase()}-${topic}.md`);
  const path = relative(name.ticketRoot, file).replace(/\\/gu, "/");
  return findAgentReadDeny(name.settingsRoot, path);
}

// どんな topic でも拒まれるときは名前の問題ではないので、topic の付け替えを求めない。
const NEUTRAL_TOPIC = "item";

function nameDeny(name: TicketName, topic: string): ReadDeny | undefined {
  const deny = topicDeny(name, topic);
  return deny && !topicDeny(name, NEUTRAL_TOPIC) ? deny : undefined;
}

/** 明示された topic が読めない名前になるときは、理由と直し方を示して止める。 */
export function assertReadableTopic(name: TicketName, topic: string): void {
  const deny = nameDeny(name, topic);
  if (!deny) return;
  throw new Error(
    `Invalid topic: "${topic}". Agents could not read the ticket: ${describeReadDeny(deny)}. ` +
      "Choose a --topic that does not match the rule.",
  );
}

/** タイトルから導いた topic から、読めない原因の語を除く。除ききれなければ `item` にする。 */
export function readableDerivedTopic(name: TicketName, topic: string): string {
  if (!nameDeny(name, topic)) return topic;
  const kept = topic
    .split("-")
    .filter((word) => !nameDeny(name, word))
    .join("-");
  return kept && !nameDeny(name, kept) ? kept : NEUTRAL_TOPIC;
}
