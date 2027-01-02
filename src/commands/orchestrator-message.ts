import type { Command } from "commander";
import {
  askMessage,
  closeMessageThread,
  listMessages,
  pruneMessages,
  readMessages,
  replyMessage,
  tellMessage,
  type InboxReading,
  type MessageAskOptions,
  type MessageCloseOptions,
  type MessagePruneOptions,
  type MessageReadOptions,
  type MessageReplyOptions,
  type MessageTellOptions,
} from "../orchestrator/message.js";
import { MessageNotSentError } from "../orchestrator/message-rules.js";

/** 上限・期限・相手の不在で送らなかったときの終了コード。引数・設定・宛先の誤りは 1。 */
const NOT_SENT_EXIT_CODE = 3;

function collectRepeatable(value: string, previous: string[] = []): string[] {
  return [...previous, value];
}

/** 出し終えるまで待つ。途中で読み手が去ったら投げ、既読にしない。 */
function writeStdout(text: string): Promise<void> {
  return new Promise((done, fail) => {
    process.stdout.write(text, (error) => (error ? fail(error) : done()));
  });
}

async function run(action: () => string | InboxReading): Promise<void> {
  try {
    const result = action();
    if (typeof result === "string") {
      await writeStdout(result);
      return;
    }
    process.stderr.write(result.warnings);
    await writeStdout(result.output);
    process.stderr.write(result.finish());
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = error instanceof MessageNotSentError ? NOT_SENT_EXIT_CODE : 1;
  }
}

const PROJECT_OPTION = ["--project <projectId>", "Project id in specdojo.config.json"] as const;
const BODY_OPTION = ["--body <text>", "Body in one line (up to 4000 characters)"] as const;
const BODY_FILE_OPTION = ["--body-file <path>", "UTF-8 file that holds the body"] as const;
const REF_OPTION_HELP = "Register item the message is about (PJR-XXXX or <project>:PJR-XXXX)";

export function registerOrchestratorMessageCommands(orchestrator: Command): void {
  const message = orchestrator
    .command("message")
    .description(
      "Exchange messages between a coordinator and the orchestrators of the projects it manages (a message is never an approval)",
    );

  message
    .command("tell")
    .description("Send an instruction or a notice that needs no reply")
    .option(...PROJECT_OPTION)
    .option("--to <label>", "Recipient in coordinator.manages (required for the coordinator)")
    .option("--ref <id>", `${REF_OPTION_HELP}; repeatable`, collectRepeatable)
    .option(...BODY_OPTION)
    .option(...BODY_FILE_OPTION)
    .option("--expires <duration>", "How long the message is valid (e.g. 2h; default: 24h)")
    .action((opts: MessageTellOptions) => run(() => tellMessage(opts)));

  message
    .command("ask")
    .description("Send a question that needs a reply (up to 3 questions per thread)")
    .option(...PROJECT_OPTION)
    .option("--to <label>", "Recipient in coordinator.manages (required for the coordinator)")
    .option("--thread <id>", "Continue this thread instead of starting a new one")
    .option("--ref <id>", `${REF_OPTION_HELP}; repeatable`, collectRepeatable)
    .option(...BODY_OPTION)
    .option(...BODY_FILE_OPTION)
    .option("--expires <duration>", "How long to accept a reply (e.g. 1h; default: 30m)")
    .option("--leave", "Send even when the recipient does not seem to be running", false)
    .action((opts: MessageAskOptions) => run(() => askMessage(opts)));

  message
    .command("reply")
    .description("Reply to a question; the coordinator must give --basis or --needs-user")
    .option(...PROJECT_OPTION)
    .requiredOption("--id <messageId>", "Question to reply to")
    .option(
      "--basis <ref>",
      "Decided or done item, or committed document, that supports the coordinator's reply; repeatable",
      collectRepeatable,
    )
    .option(
      "--needs-user",
      "Say that the user has to decide, and extend the deadline by 24h",
      false,
    )
    .option(...BODY_OPTION)
    .option(...BODY_FILE_OPTION)
    .action((opts: MessageReplyOptions) => run(() => replyMessage(opts)));

  message
    .command("read")
    .description("Show the unread messages to this project and mark them as read")
    .option(...PROJECT_OPTION)
    .option("--id <messageId>", "Show this one message again")
    .action((opts: MessageReadOptions) => run(() => readMessages(opts)));

  message
    .command("list")
    .description("List unread, unanswered and expired messages without their bodies")
    .option(...PROJECT_OPTION)
    .action((opts: { project?: string }) => run(() => listMessages(opts)));

  message
    .command("close")
    .description("Close a thread so that no more messages can be added to it")
    .option(...PROJECT_OPTION)
    .requiredOption("--thread <id>", "Thread to close")
    .requiredOption("--reason <text>", "Why the thread is closed")
    .action((opts: MessageCloseOptions) => run(() => closeMessageThread(opts)));

  message
    .command("prune")
    .description("Remove threads that closed or expired more than 30 days ago")
    .option(...PROJECT_OPTION)
    .option("--dry-run", "List the threads without removing them", false)
    .action((opts: MessagePruneOptions) => run(() => pruneMessages(opts)));
}
