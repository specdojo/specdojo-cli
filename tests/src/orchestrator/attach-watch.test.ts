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
  const update = {
    before: "0.18.0",
    after: "0.19.0",
    modulePath: "/new/watch.js",
    fingerprint: "build-1",
  };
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

it("starts a new process at the next check after the process exited", async () => {
  const dead = child();
  const next = child();
  fork.mockReturnValueOnce(dead).mockReturnValueOnce(next);
  const watch = createWatchProcess<{ count: number }>({ args: [], modulePath: "/watch.js" });
  const failed = watch.check();
  dead.emit("exit", null, "SIGKILL");
  await expect(failed).rejects.toThrow("exited (SIGKILL)");
  const again = watch.check();
  next.emit("message", { result: { count: 1 } });
  await expect(again).resolves.toEqual({ count: 1 });
  watch.close();
});

it("keeps the first version and latest fingerprint across consecutive watch replacements", async () => {
  const old = child();
  const middle = child();
  const latest = child();
  fork.mockReturnValueOnce(old).mockReturnValueOnce(middle).mockReturnValueOnce(latest);
  const watch = createWatchProcess({ args: ["all", "prj-0001"], modulePath: "/old/watch.js" });
  const pending = watch.check();
  old.emit("message", {
    update: {
      before: "0.19.0",
      after: "0.19.1",
      fingerprint: "build-1",
      modulePath: "/middle/watch.js",
    },
  });
  const update = {
    before: "0.19.1",
    after: "0.19.2",
    fingerprint: "build-2",
    modulePath: "/latest/watch.js",
  };
  middle.emit("message", { update });
  // 古い子の遅延返信で最新の更新を上書きしない。
  old.emit("message", { update: { ...update, fingerprint: "stale" } });
  const result = { project: "prj-0001", counts: { total: 0 }, changes: [] };
  latest.emit("message", { result });
  await expect(pending).resolves.toEqual({
    ...result,
    versionUpdate: { ...update, before: "0.19.0" },
  });
  expect(fork).toHaveBeenCalledTimes(3);
  const again = watch.check();
  latest.emit("message", { result });
  await expect(again).resolves.toEqual(result);
  watch.close();
});
