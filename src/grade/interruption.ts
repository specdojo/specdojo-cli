import type { GradeStopSummary, GradeStopWatch } from "../shared/agent-plan.js";

/** Exit code of a grade run that stopped on `exec stop` or a signal; same as exec run. */
export const GRADE_RUN_STOP_EXIT_CODE = 76;

const HANDLED_SIGNALS = ["SIGINT", "SIGTERM"] as const;
type HandledSignal = (typeof HANDLED_SIGNALS)[number];
const SIGNAL_NUMBERS: Record<HandledSignal, number> = { SIGINT: 2, SIGTERM: 15 };

type SignalSource = {
  on: (signal: HandledSignal, handler: () => void) => unknown;
  off: (signal: HandledSignal, handler: () => void) => unknown;
};

/**
 * Stop handling of one grade run. The run polls `stopReason()` while agents execute; it reports
 * the first SIGINT / SIGTERM, or an applicable `exec stop` request, and aborts all running agents
 * through `signal`. A second signal exits at once, except inside
 * `critical()` (applying, committing and integrating results), which it lets finish first.
 */
export class GradeRunInterruption {
  private readonly controller = new AbortController();
  private received: HandledSignal | undefined;
  private requested: string | undefined;
  private poller: ReturnType<typeof setInterval> | undefined;
  private criticalDepth = 0;
  private exitAfterCritical: number | undefined;
  private readonly handlers = new Map<HandledSignal, () => void>();
  private readonly signals: SignalSource;
  private readonly exit: (code: number) => void;
  private readonly write: (line: string) => void;

  constructor(
    private readonly stopWatch?: GradeStopWatch,
    options: {
      signals?: SignalSource;
      exit?: (code: number) => void;
      write?: (line: string) => void;
    } = {},
  ) {
    this.signals = options.signals ?? process;
    this.exit = options.exit ?? ((code) => process.exit(code));
    this.write = options.write ?? ((line) => process.stderr.write(line));
  }

  /** Aborted on the first signal; pass it to the agent so its process group is stopped. */
  get signal(): AbortSignal {
    return this.controller.signal;
  }

  install(): void {
    if (this.stopWatch) {
      this.poller = setInterval(() => this.stopReason(), 100);
      this.poller.unref();
    }
    for (const name of HANDLED_SIGNALS) {
      const handler = () => this.onSignal(name);
      this.handlers.set(name, handler);
      this.signals.on(name, handler);
    }
  }

  dispose(): void {
    if (this.poller) clearInterval(this.poller);
    for (const [name, handler] of this.handlers) this.signals.off(name, handler);
    this.handlers.clear();
    this.stopWatch?.unregister();
  }

  /** Why the run should start no new document, if it should stop. */
  stopReason(): string | undefined {
    if (this.received) return this.received;
    this.requested ??= this.stopWatch?.pending();
    if (this.requested) this.controller.abort();
    return this.requested;
  }

  /** Run a section that a second signal must not cut (results half applied or merged). */
  async critical<T>(section: () => Promise<T>): Promise<T> {
    this.criticalDepth += 1;
    try {
      return await section();
    } finally {
      this.criticalDepth -= 1;
      if (this.criticalDepth === 0 && this.exitAfterCritical !== undefined)
        this.exit(this.exitAfterCritical);
    }
  }

  /** Record the stop; see GradeStopWatch.finish. */
  finish(summary: GradeStopSummary, record: boolean): string | undefined {
    return this.stopWatch?.finish(summary, record);
  }

  private onSignal(name: HandledSignal): void {
    if (this.received === undefined) {
      this.received = name;
      this.write(
        `grade run: received ${name}; stopping the running agent, then integrating the graded ` +
          "documents (send it again to exit at once)\n",
      );
      this.controller.abort();
      return;
    }
    const code = 128 + SIGNAL_NUMBERS[name];
    if (this.criticalDepth > 0) {
      this.write(`grade run: received ${name} again; exiting after the current integration\n`);
      this.exitAfterCritical = code;
      return;
    }
    this.write(`grade run: received ${name} again; exiting now. Rerun the same --run-id\n`);
    this.exit(code);
  }
}
