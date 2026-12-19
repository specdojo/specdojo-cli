import { existsSync } from "node:fs";
import { join } from "node:path";
import { readYaml } from "../shared/fs.js";
import { applyScheduleCalendar, defaultScheduleCalendar } from "../shared/schedule-index.js";
import type { ScheduleCalendar } from "../exec/types.js";

export type TimelineTrackSchedule = {
  track: string;
  order: number;
  domains: string[];
  status: "not_started" | "draft" | "primary";
  estimateDays?: number;
  parallel_group?: string;
  depends_on: string[];
  startDate?: string;
  endDate?: string;
  wave: number;
};

// The project calendar comes exclusively from sch-defaults.yaml.
export function resolveDashboardCalendar(schedulePath: string): ScheduleCalendar {
  const defaults = join(schedulePath, "sch-defaults.yaml");
  const base = defaultScheduleCalendar();
  if (!existsSync(defaults)) return base;
  const doc = readYaml(defaults) as { calendar?: unknown } | null;
  return applyScheduleCalendar(base, doc?.calendar) ?? base;
}
