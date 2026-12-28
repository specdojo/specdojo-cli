// 個票のファイル名（`pjr-xxxx-<topic>.md`）が agent の読み取りの拒否に当たらないかを調べる
// （PJR-7F1M・PJR-9D8T）。起票・topic の変更・exec run の起動の前に使う。
import { join, relative } from "node:path";

import { describeReadDeny, findAgentReadDeny, type ReadDeny } from "../shared/agent-read-deny.js";

export type TicketLocation = {
  /** 許可設定を読むリポジトリ。 */
  settingsRoot: string;
  /** 個票を置くリポジトリ（同期の作業場所では settingsRoot と異なる）。 */
  ticketRoot: string;
  registerPath: string;
};

export type TicketName = TicketLocation & {
  id: string;
};

export function ticketRelativePath(location: TicketLocation, filename: string): string {
  return relative(location.ticketRoot, join(location.registerPath, filename)).replace(/\\/gu, "/");
}

export function findTicketFileReadDeny(
  location: TicketLocation,
  filename: string,
): ReadDeny | undefined {
  return findAgentReadDeny(location.settingsRoot, ticketRelativePath(location, filename));
}

function topicDeny(name: TicketName, topic: string): ReadDeny | undefined {
  return findTicketFileReadDeny(name, `${name.id.toLowerCase()}-${topic}.md`);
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

/** 採番または明示した ID で実際の個票名が拒否規則に当たるとき、止めずに規則と直し方を警告する。 */
export function printUnreadableTicketWarning(
  location: TicketLocation,
  filename: string,
  id: string,
  deny: ReadDeny,
): void {
  const path = ticketRelativePath(location, filename);
  process.stdout.write(
    `Warning: agents cannot read the ticket ${path}: ${describeReadDeny(deny)}. ` +
      `Move it to another ID with \`register renumber --id ${id} --to <new-id>\` or adjust the rule.\n`,
  );
}
