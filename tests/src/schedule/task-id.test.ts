import { Command } from "commander";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { buildScheduleTrack } from "../../../src/schedule/build.js";
import { buildTaskView } from "../../../src/exec/task-view.js";
import { buildPhaseModeIndex, resolveApproach } from "../../../src/exec/strategy.js";
import { extractLocalId, extractPhaseSuffix } from "../../../src/schedule/phase-sets.js";
import { buildScheduleIndex } from "../../../src/shared/schedule-index.js";
import {
  allocateScheduleTaskId,
  legacyScheduleTaskId,
  scheduleTaskContext,
  taskBelongsToTrack,
} from "../../../src/shared/schedule-task-id.js";
import { validateAll } from "../../../src/exec/schedule/schedule.js";
import { registerExecCommands } from "../../../src/exec/exec.js";
import {
  createScheduleTrackDocument,
  registerScheduleCommands,
} from "../../../src/schedule/schedule.js";
import { PJR_ID_ALPHABET } from "../../../src/register/item.js";
import { dump } from "../../../src/shared/yaml.js";

const track = "kata-wave-6-project";
const localId = "prj-success-criteria-and-acceptance-criteria-sample";
const legacy = `T-${track.toUpperCase()}-${localId}-090`;

describe("compact schedule task IDs", () => {
  it("draws readable unique IDs, retries collisions, and rejects overlong tracks", () => {
    const reserved = new Set(["T-LAUNCH-0000", "T-LAUNCH-ZZZZ"]);
    const draws = ["0000", "ZZZZ", "AB9X"];
    expect(allocateScheduleTaskId("launch", reserved, () => draws.shift()!)).toBe("T-LAUNCH-AB9X");
    expect(reserved.has("T-LAUNCH-AB9X")).toBe(true);
    expect(allocateScheduleTaskId("x".repeat(21), new Set())).toHaveLength(28);
    expect(() => allocateScheduleTaskId("x".repeat(22), new Set())).toThrow("rename the track");
    const id = allocateScheduleTaskId(track, new Set());
    expect(id).toMatch(/^T-KATA-WAVE-6-PROJECT-[0-9A-HJKMNP-TV-Z]{4}$/);
    expect([...id.slice(-4)].every((char) => PJR_ID_ALPHABET.includes(char))).toBe(true);
    expect(taskBelongsToTrack(id, track)).toBe(true);
    expect(taskBelongsToTrack(legacy, track)).toBe(true);
    expect(taskBelongsToTrack(id, "other")).toBe(false);
    expect(extractLocalId(id)).toBeUndefined();
    expect(extractPhaseSuffix(id)).toBeUndefined();
    expect(
      scheduleTaskContext({
        local_id: localId,
        phase_set: "first",
        phase_id: "review",
        phase_suffix: "090",
        cycle: 2,
        iteration: 3,
      }),
    ).toBe(`${localId} first/review/090 C2 I3`);
  });

  it("builds and rebuilds readable IDs, resolves metadata, rejects duplicates and reads legacy tracks", async () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-compact-task-"));
    try {
      writeFileSync(
        join(root, "catalog.yaml"),
        dump({
          groups: [
            {
              name: "docs",
              deliverables: [
                { local_id: localId, kind: "work", path: "sample.md", depends_on: [] },
              ],
            },
          ],
        }),
      );
      const strategy = {
        kind: "strategy",
        id: "prj-test:sch-strategy-test",
        project_id: "prj-test",
        track,
        scope: {
          catalogs: [{ id: "prj-test:catalog", path: "/catalog.yaml" }],
          include_kinds: ["work"],
        },
        phase_sets: {
          review: [
            { id: "draft", name: "Draft", task_suffix: "080", duration_days: 1 },
            {
              id: "review",
              name: "Review",
              task_suffix: "090",
              duration_days: 1,
              mode: "review",
              approach: "freeform",
            },
          ],
        },
        default_phase_sets: ["review"],
        owner_rules: [{ local_ids: [localId], owner: "ARC" }],
      };
      const strategyPath = join(root, `sch-strategy-${track}.yaml`);
      writeFileSync(strategyPath, dump(strategy));
      const built = buildScheduleTrack(strategyPath, root);
      expect(built.errors).toEqual([]);
      expect(built.tasks).toHaveLength(2);
      const id = built.tasks[1].id!;
      expect(id).toMatch(/^T-KATA-WAVE-6-PROJECT-[0-9A-HJKMNP-TV-Z]{4}$/);
      expect(new Set(built.tasks.map((task) => task.id)).size).toBe(2);
      expect(built.tasks[1]).toMatchObject({
        id,
        local_id: localId,
        phase_suffix: "090",
        depends_on: [built.tasks[0].id],
      });
      const trackPath = join(root, `sch-track-${track}.yaml`);
      const doc = { kind: "track", track, tasks: built.tasks };
      writeFileSync(trackPath, dump(doc));
      expect(buildScheduleIndex(root).nodes.has(id)).toBe(true);
      expect(buildScheduleTrack(strategyPath, root).tasks).toEqual(built.tasks);
      // Exercise the real --force path: its YAML must persist the same assigned IDs.
      mkdirSync(join(root, ".specdojo"));
      writeFileSync(
        join(root, ".specdojo", "specdojo.config.json"),
        JSON.stringify({
          version: 1,
          current_project: "prj-test",
          projects: {
            "prj-test": {
              schedule_path: ".",
              execution_path: "execution",
            },
          },
        }),
      );
      const cwd = process.cwd();
      const exitCode = process.exitCode;
      const keys = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"];
      const env = keys.map((key) => process.env[key]);
      const output: string[] = [];
      const stdout = vi.spyOn(process.stdout, "write").mockImplementation((chunk: unknown) => {
        output.push(String(chunk));
        return true;
      });
      try {
        for (const key of keys) delete process.env[key];
        process.chdir(root);
        process.exitCode = undefined;
        const program = new Command();
        registerScheduleCommands(program);
        await program.parseAsync(["schedule", "build", "--track", track, "--force"], {
          from: "user",
        });
        expect(process.exitCode).not.toBe(1);
        expect([...buildScheduleIndex(root).nodes.keys()]).toContain(id);
        expect(buildScheduleTrack(strategyPath, root).tasks).toEqual(built.tasks);
        const status = new Command();
        registerExecCommands(status);
        await status.parseAsync(["exec", "status", "--state", "todo"], { from: "user" });
        expect(output.join(" ")).toContain(`${id} (${localId} review/review/090)`);

        // --force must also persist the implicit IDs anchoring old execution history.
        const legacyTasks = built.tasks.map(({ id: _id, ...task }) => ({
          ...task,
          depends_on: [],
        }));
        writeFileSync(trackPath, dump({ ...doc, tasks: legacyTasks }));
        await program.parseAsync(["schedule", "build", "--track", track, "--force"], {
          from: "user",
        });
        expect(process.exitCode).not.toBe(1);
        expect(buildScheduleTrack(strategyPath, root).tasks.map((task) => task.id)).toEqual(
          legacyTasks.map((task) => legacyScheduleTaskId(track, task)),
        );
        expect(buildScheduleIndex(root).nodes.has(legacy)).toBe(true);
        writeFileSync(trackPath, dump(doc));
      } finally {
        stdout.mockRestore();
        process.chdir(cwd);
        process.exitCode = exitCode;
        keys.forEach((key, i) => {
          if (env[i] === undefined) delete process.env[key];
          else process.env[key] = env[i];
        });
      }

      // A removed combination retires its ID. Reintroducing it must draw a new ID.
      const reducedStrategy = {
        ...strategy,
        phase_sets: { review: [strategy.phase_sets.review[0]] },
      };
      writeFileSync(strategyPath, dump(reducedStrategy));
      const reduced = buildScheduleTrack(strategyPath, root);
      expect(reduced.retiredTaskIds).toContain(id);
      writeFileSync(trackPath, dump(createScheduleTrackDocument({ ...reduced })));
      writeFileSync(strategyPath, dump(strategy));
      const restored = buildScheduleTrack(strategyPath, root);
      expect(restored.errors).toEqual([]);
      expect(restored.tasks[0].id).toBe(built.tasks[0].id);
      expect(restored.tasks[1].id).not.toBe(id);
      expect(restored.retiredTaskIds).toContain(id);
      // Keep the original track for the following metadata/read-compatibility checks.
      writeFileSync(trackPath, dump(doc));
      // No ready snapshot: doing/blocked tasks must resolve without parsing their hashes.
      expect(buildTaskView(root, join(root, "execution"), id)).toMatchObject({
        local_id: localId,
        mode: "review",
        approach: "freeform",
      });
      writeFileSync(
        trackPath,
        dump({
          ...doc,
          tasks: built.tasks.map(({ id: _id, ...task }) => ({ ...task, depends_on: [] })),
        }),
      );
      expect(buildScheduleIndex(root).nodes.has(legacy)).toBe(true);
      writeFileSync(trackPath, dump({ ...doc, tasks: [built.tasks[0], built.tasks[0]] }));
      expect(buildScheduleTrack(strategyPath, root).errors.join(" ")).toContain(
        "Duplicate saved task ID",
      );
      expect(validateAll(root).errors.join(" ")).toContain("Duplicate task ID");
      // A compact ID must not be inferred from a hash or depend on the order of generation.
      writeFileSync(trackPath, dump(doc));
      strategy.owner_rules[0].owner = "DEV";
      writeFileSync(strategyPath, dump(strategy));
      expect(buildScheduleTrack(strategyPath, root).tasks.map((task) => task.id)).toEqual(
        built.tasks.map((task) => task.id),
      );
      const repeated = {
        ...strategy,
        default_phase_sets: {
          cycles: 2,
          sequence: [{ phase_set: "review", iterations: 2 }],
        },
      };
      writeFileSync(strategyPath, dump(repeated));
      const loop = buildScheduleTrack(strategyPath, root);
      expect(loop.errors).toEqual([]);
      expect(loop.tasks).toHaveLength(8);
      expect(new Set(loop.tasks.map((task) => task.id)).size).toBe(8);
      writeFileSync(trackPath, dump(createScheduleTrackDocument(loop)));
      expect(buildScheduleTrack(strategyPath, root).tasks).toEqual(loop.tasks);
      writeFileSync(strategyPath, dump({ ...strategy, track: "x".repeat(22) }));
      expect(buildScheduleTrack(strategyPath, root).errors.join(" ")).toContain("rename the track");
      // The track-name limit only applies when allocating a new compact ID.
      const longTrack = buildScheduleTrack(strategyPath, root, undefined, false);
      writeFileSync(
        join(root, `sch-track-${longTrack.track}.yaml`),
        dump(createScheduleTrackDocument(longTrack)),
      );
      const preserved = buildScheduleTrack(strategyPath, root);
      expect(preserved.errors).toEqual([]);
      expect(preserved.tasks.map((task) => task.id)).toEqual(
        longTrack.tasks.map((task) => legacyScheduleTaskId(longTrack.track, task)),
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it.each(["implicit", "explicit", "hash"])(
    "preserves %s saved IDs and allocates short IDs only for added combinations",
    (form) => {
      const root = mkdtempSync(join(tmpdir(), "specdojo-legacy-rebuild-"));
      try {
        writeFileSync(
          join(root, "catalog.yaml"),
          dump({
            groups: [{ deliverables: [{ local_id: localId, kind: "work", path: "sample.md" }] }],
          }),
        );
        const strategy = {
          id: "prj-test:sch-strategy-test",
          track,
          scope: {
            catalogs: [{ id: "prj-test:catalog", path: "/catalog.yaml" }],
            include_kinds: ["work"],
          },
          phase_sets: {
            review: [{ id: "review", name: "Review", task_suffix: "090", duration_days: 1 }],
          },
          default_phase_sets: {
            cycles: 2,
            sequence: [{ phase_set: "review", iterations: 2 }],
          },
          owner_rules: [{ local_ids: [localId], owner: "ARC" }],
          group_milestones: [
            {
              catalog_id: "prj-test:catalog",
              milestone: { id: "M-TEST-done", name: "Done", owner: "PM" },
            },
          ],
        };
        const path = join(root, `sch-strategy-${track}.yaml`);
        const trackPath = join(root, `sch-track-${track}.yaml`);
        writeFileSync(path, dump(strategy));
        // Construct a pre-shortening track with distinct cycle/iteration identities.
        const original = buildScheduleTrack(path, root, undefined, false);
        expect(original.errors).toEqual([]);
        expect(original.tasks).toHaveLength(4);
        const ids = original.tasks.map((task, i) =>
          form === "hash"
            ? `T-H01234567-${String(i).padStart(16, "0")}`
            : legacyScheduleTaskId(track, task),
        );
        const oldTasks = original.tasks.map((task, i) => ({
          ...task,
          ...(form === "implicit" ? {} : { id: ids[i] }),
          depends_on: i === 0 ? [] : [ids[i - 1]],
        }));
        writeFileSync(trackPath, dump({ kind: "track", track, tasks: oldTasks }));

        const rebuilt = buildScheduleTrack(path, root);
        expect(rebuilt.errors).toEqual([]);
        expect(rebuilt.tasks.map((task) => task.id)).toEqual(ids);
        expect(rebuilt.tasks.map((task) => task.depends_on)).toEqual(
          oldTasks.map((task) => task.depends_on),
        );
        expect(rebuilt.milestones[0].depends_on).toEqual([ids.at(-1)]);
        expect(rebuilt.retiredTaskIds).toEqual([]);

        // Add one phase, yielding one new combination for each cycle/iteration pair.
        strategy.phase_sets.review.push({
          id: "finalize",
          name: "Finalize",
          task_suffix: "100",
          duration_days: 1,
        });
        writeFileSync(path, dump(strategy));
        const extended = buildScheduleTrack(path, root);
        expect(extended.errors).toEqual([]);
        expect(
          extended.tasks.filter((task) => task.phase_suffix === "090").map((task) => task.id),
        ).toEqual(ids);
        const added = extended.tasks.filter((task) => task.phase_suffix === "100");
        expect(added).toHaveLength(4);
        for (const task of added) {
          expect(task.id).toMatch(/^T-KATA-WAVE-6-PROJECT-[0-9A-HJKMNP-TV-Z]{4}$/);
          expect(ids).not.toContain(task.id);
        }
        expect(new Set(extended.tasks.map((task) => task.id)).size).toBe(8);
        expect(extended.retiredTaskIds).toEqual([]);
        writeFileSync(trackPath, dump(createScheduleTrackDocument(extended)));
        expect(buildScheduleTrack(path, root).tasks).toEqual(extended.tasks);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    },
  );

  it("keeps 28-character legacy IDs and shortens the next character", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-task-boundary-"));
    try {
      const localIds = ["x".repeat(20), "x".repeat(21)];
      writeFileSync(
        join(root, "catalog.yaml"),
        dump({
          groups: [
            {
              name: "docs",
              deliverables: localIds.map((local_id) => ({
                local_id,
                kind: "work",
                path: `${local_id}.md`,
              })),
            },
          ],
        }),
      );
      const path = join(root, "sch-strategy-a.yaml");
      writeFileSync(
        path,
        dump({
          id: "prj-test:sch-strategy-a",
          track: "a",
          scope: {
            catalogs: [{ id: "prj-test:catalog", path: "/catalog.yaml" }],
            include_kinds: ["work"],
          },
          phase_sets: {
            first: [{ id: "draft", name: "Draft", task_suffix: "090", duration_days: 1 }],
          },
          default_phase_sets: ["first"],
          owner_rules: [{ local_ids: localIds, owner: "DEV" }],
        }),
      );
      const result = buildScheduleTrack(path, root);
      expect(result.errors).toEqual([]);
      expect(result.tasks[0].id).toBeUndefined();
      expect(`T-A-${localIds[0]}-090`).toHaveLength(28);
      expect(result.tasks[1].id).toMatch(/^T-A-[0-9A-HJKMNP-TV-Z]{4}$/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("uses compact IDs for cross-deliverable passes and preserves legacy pass metadata", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-compact-pass-"));
    try {
      const localIds = ["a", "b"];
      writeFileSync(
        join(root, "catalog.yaml"),
        dump({
          groups: [
            {
              name: "docs",
              deliverables: localIds.map((id) => ({
                local_id: id,
                kind: "work",
                path: `${id}.md`,
                depends_on: [],
              })),
            },
          ],
        }),
      );
      const passId = "project-definition-cross-deliverable-dedup";
      const strategy = {
        kind: "strategy",
        id: "prj-test:sch-strategy-test",
        track,
        scope: {
          catalogs: [{ id: "prj-test:catalog", path: "/catalog.yaml" }],
          include_kinds: ["work"],
        },
        phase_sets: {
          first: [{ id: "draft", name: "Draft", task_suffix: "010", duration_days: 1 }],
          refine: [{ id: "refine", name: "Refine", task_suffix: "070", duration_days: 1 }],
        },
        default_phase_sets: ["first", "refine"],
        owner_rules: [{ local_ids: localIds, owner: "ARC" }],
        phase_gates: [
          {
            id: "G-TEST-first",
            name: "First",
            after_phase_sets: ["first"],
            owner: "PM",
            scope: { local_ids: localIds },
          },
        ],
        cross_deliverable_passes: [
          {
            id: passId,
            name: "Dedup",
            task_suffix: "060",
            duration_days: 1,
            owner: "ARC",
            after_gate: "G-TEST-first",
            before_phase_set: "refine",
            approach: "cross-deliverable-dedup",
            scope: { local_ids: localIds },
          },
        ],
      };
      const path = join(root, `sch-strategy-${track}.yaml`);
      writeFileSync(path, dump(strategy));
      const result = buildScheduleTrack(path, root);
      expect(result.errors).toEqual([]);
      const legacyPass = `T-${track.toUpperCase()}-${passId}-060`;
      const id = result.tasks.find((task) => task.phase_id === passId)!.id!;
      expect(id).toMatch(/^T-KATA-WAVE-6-PROJECT-[0-9A-HJKMNP-TV-Z]{4}$/);
      expect(result.tasks.find((task) => task.id === id)).toMatchObject({
        target_local_ids: localIds,
        depends_on: ["G-TEST-first"],
      });
      for (const task of result.tasks.filter((task) => task.phase_set === "refine"))
        expect(task.depends_on).toContain(id);
      writeFileSync(
        join(root, `sch-track-${track}.yaml`),
        dump({ kind: "track", track, tasks: result.tasks }),
      );
      // Rebuilds persist IDs even for the short phase tasks that initially omitted id.
      expect(buildScheduleTrack(path, root).tasks).toEqual(
        result.tasks.map((task) => ({
          ...task,
          id: task.id ?? legacyScheduleTaskId(track, task),
        })),
      );
      const index = buildPhaseModeIndex(root);
      for (const pass of [id, legacyPass])
        expect(resolveApproach(undefined, pass, index)).toBe("cross-deliverable-dedup");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
