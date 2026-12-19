import { EventEmitter } from "node:events";
import { beforeEach, expect, it, vi } from "vitest";

const { fork } = vi.hoisted(() => ({ fork: vi.fn() }));
vi.mock("node:child_process", () => ({ fork }));
import { createWatchProcess } from "../../../src/orchestrator/attach-watch.js";

function child() {
  return Object.assign(new EventEmitter(), {
    connected: true,
    send: vi.fn(),
    kill: vi.fn(),
    disconnect: vi.fn(),
    unref: vi.fn(),
  });
}
beforeEach(() => {
  fork.mockReset();
});
it("replaces the watch with the same arguments and leaves the cursor intact; reports the update once", async () => {
  const old = child();
  const next = child();
  fork.mockReturnValueOnce(old).mockReturnValueOnce(next);
  const watch = createWatchProcess({
    args: ["all", "prj-0001"],
    modulePath: "/old/watch.js",
    execArgv: [],
  });
  const pending = watch.check();
  const update = { before: "0.18.0", after: "0.19.0", modulePath: "/new/watch.js" };
  old.emit("message", { update });
  expect(old.kill).toHaveBeenCalledWith("SIGKILL");
  expect(fork).toHaveBeenLastCalledWith(
    "/new/watch.js",
    ["all", "prj-0001"],
    expect.objectContaining({ execArgv: [] }),
  );
  expect(next.send).toHaveBeenCalledWith("check", expect.any(Function));
  // 遅れて届く旧プロセスの終了や結果で、新しい確認を失敗させない。
  old.emit("exit", 0, "SIGKILL");
  old.emit("message", { error: "stale" });
  const result = { project: "prj-0001", counts: { total: 0 }, changes: [] };
  next.emit("message", { result });
  await expect(pending).resolves.toEqual({ ...result, versionUpdate: update });
  const again = watch.check();
  next.emit("message", { result });
  await expect(again).resolves.toEqual(result);
  watch.close();
  expect(next.kill).toHaveBeenCalledWith("SIGKILL");
});
