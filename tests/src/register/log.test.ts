import { describe, expect, it } from "vitest";
import type { RegisterEventV1 } from "../../../src/register/events.js";
import {
  attributeByRefs,
  commitRefs,
  formatRegisterLog,
  itemIdsFromPaths,
  itemStateTimes,
  mergedSideCommits,
  parseLogCommits,
  type LogCommit,
  type RegisterLogResult,
} from "../../../src/register/log.js";

function commit(hash: string, parents: string[], extra: Partial<LogCommit> = {}): LogCommit {
  return { commit: hash, parents, date: "2026-01-01T00:00:00Z", subject: hash, body: "", ...extra };
}

function byHash(commits: LogCommit[]): Map<string, LogCommit> {
  return new Map(commits.map((entry) => [entry.commit, entry]));
}

describe("register log parts (PJR-TWKF)", () => {
  it("reads commits with multi-line bodies and normalizes the date to UTC", () => {
    const output =
      "\u001eaaa\u001fbbb ccc\u001f2026-01-02T08:00:00+09:00\u001fsubject | x\u001fline 1\n\nRefs: p:PJR-AAAA\n\u001f\n";

    expect(parseLogCommits(output)).toEqual([
      {
        commit: "aaa",
        parents: ["bbb", "ccc"],
        date: "2026-01-01T23:00:00Z",
        subject: "subject | x",
        body: "line 1\n\nRefs: p:PJR-AAAA\n",
      },
    ]);
  });

  it("separates the refs of this project from those of other projects", () => {
    expect(commitRefs("Refs: prj-0001:PJR-AAAA\n\nCo-Authored-By: x", "prj-0001")).toEqual({
      own: ["PJR-AAAA"],
      other: false,
    });
    expect(commitRefs("Refs: prj-0002:PJR-AAAA", "prj-0001")).toEqual({ own: [], other: true });
    expect(commitRefs("Refs: PJR-AAAA, prj-0001:PJR-BBBB", "prj-0001").own).toEqual([
      "PJR-AAAA",
      "PJR-BBBB",
    ]);
    expect(commitRefs("mentions PJR-AAAA", "prj-0001")).toEqual({ own: [], other: false });
  });

  it("reads a repository value and keeps another repository's item apart (PJR-PAA8)", () => {
    const isOwn = (id: string): boolean => id === "a1b2c3";
    const body = "Refs: a1b2c3/prj-0001:PJR-AAAA, zzzzzz/prj-0001:PJR-BBBB";

    expect(commitRefs(body, "prj-0001", isOwn)).toEqual({ own: ["PJR-AAAA"], other: true });
    expect(commitRefs("Refs: a1b2c3/prj-0002:PJR-AAAA", "prj-0001", isOwn).own).toEqual([]);
    // 自分の値が分からなければ、どの値も自分のものとみなさない。
    expect(commitRefs(body, "prj-0001")).toEqual({ own: [], other: true });
  });

  it("follows the merged side only to the fork point", () => {
    // base - m1 - merge / m1 から分かれた side1 - side2 を取り込む。m1 自身も merge。
    const commits = [
      commit("base", []),
      commit("m1", ["base", "x"]),
      commit("side1", ["m1"]),
      commit("side2", ["side1"]),
      commit("trunk", ["m1"]),
      commit("merge", ["trunk", "side2"]),
    ];

    expect(mergedSideCommits(commits[5], byHash(commits))).toEqual(["side2", "side1"]);
  });

  it("attributes nothing when the fork point is not found", () => {
    const commits = [
      commit("a", []),
      commit("unrelated", []),
      commit("merge", ["a", "unrelated"], { body: "Refs: p:PJR-AAAA" }),
    ];

    expect(mergedSideCommits(commits[2], byHash(commits))).toEqual([]);
  });

  it("gives the item of a merge to its side, but not when the merge names several items", () => {
    const source = { repo: "project", repoRoot: "/", ref: "HEAD" };
    const attribute = (body: string) =>
      attributeByRefs(
        source,
        [
          commit("base", []),
          commit("side", ["base"]),
          commit("trunk", ["base"]),
          commit("merge", ["trunk", "side"], { body }),
        ],
        "p",
        (id) => (id === "PJR-ZZZZ" ? undefined : id),
      );

    expect(attribute("Refs: p:PJR-AAAA").items.get("side")).toEqual(["PJR-AAAA"]);
    expect(attribute("Refs: p:PJR-AAAA, p:PJR-BBBB").items.has("side")).toBe(false);
    expect(attribute("Refs: p:PJR-ZZZZ").items.size).toBe(0);
    expect([...attribute("Refs: q:PJR-AAAA").otherProject].sort()).toEqual(["merge", "side"]);
  });

  it("reads item IDs from ticket, event and run record paths", () => {
    expect(
      itemIdsFromPaths(
        [
          "docs/p/register/pjr-aaaa-topic.md",
          "docs/p/register/events/pjr-bbbb.yaml",
          "docs/p/register/generated/pjr-cccc-x.md",
          "docs/p/execution/runs/register/PJR-DDDD/run/result.md",
          "docs/p/execution/runs/job/PJR-EEEE/run/result.md",
          "src/pjr-ffff-x.md",
        ],
        "docs/p/register",
        "docs/p/execution",
      ),
    ).toEqual(["PJR-AAAA", "PJR-BBBB", "PJR-DDDD"]);
  });

  it("counts additions and status changes, and falls back to ticket dates without events", () => {
    const event = (action: string, from: string | null, to: string, ts: string) =>
      ({ action, from_status: from, to_status: to, ts }) as RegisterEventV1;
    const item = { registeredAt: "2026-01-01T00:00:00Z", completedAt: "-" };

    expect(
      itemStateTimes(item, [
        event("add", null, "open", "t1"),
        event("update", "open", "open", "t2"),
        event("close", "open", "done", "t3"),
      ]),
    ).toEqual(["t1", "t3"]);
    expect(itemStateTimes(item, [])).toEqual(["2026-01-01T00:00:00Z"]);
  });

  it("keeps one line per item and shortens long conclusions and commit lists", () => {
    const commits = ["1", "2", "3", "4"].map((digit) => ({
      repo: "cli",
      commit: digit.repeat(40),
      date: "2026-01-02T00:00:00Z",
      subject: "s",
    }));
    const result: RegisterLogResult = {
      project: "prj-0001",
      since: "2026-01-01",
      until: null,
      statuses: null,
      repositories: [],
      counts: {
        items: 3,
        unregistered: 1,
        excluded: { bookkeeping: 5, merges: 2, other_projects: 1 },
      },
      items: [
        {
          date: "2026-01-02",
          changed_at: "2026-01-02T00:00:00Z",
          id: "PJR-AAAA",
          type: "todo",
          status: "done",
          title: "Title",
          conclusion: `line 1\n${"あ".repeat(100)}`,
          commits,
        },
        {
          date: "2026-01-01",
          changed_at: "2026-01-01T00:00:00Z",
          id: "PJR-BBBB",
          type: "issue",
          status: "open",
          title: "Open item",
          conclusion: null,
          commits: [],
        },
      ],
      unregistered: [{ ...commits[0], repo: "project", date: "2026-01-01T20:00:00Z" }],
    };

    expect(formatRegisterLog(result, "Asia/Tokyo").split("\n")).toEqual([
      "Items changed in prj-0001 (2026-01-01..): 2 of 3",
      "",
      "date        id        type   status  commits                                       title => conclusion",
      `2026-01-02  PJR-AAAA  todo   done    cli:222222222,cli:333333333,cli:444444444 +1  Title => line 1 ${"あ".repeat(73)}...`,
      "2026-01-01  PJR-BBBB  issue  open    -                                             Open item",
      "",
      "Commits without a register item: 1",
      "",
      "date        commit             subject",
      "2026-01-02  project:111111111  s",
      "",
      "Left out: 5 bookkeeping commits, 2 merges, 1 commits of other projects",
      "",
    ]);
  });
});
