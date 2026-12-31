import { Command } from "commander";
import { specdojoPackageVersion } from "../shared/package-paths.js";
import {
  getOutputLocale,
  readConfigUnvalidated,
  registerProjectCommands,
} from "../shared/specdojo-config.js";
import { registerConfigCommands } from "./config.js";
import { applyStabilityLabels } from "../shared/command-stability.js";
import { installAgentRoleGuard } from "../shared/agent-role.js";
import { registerExecCommands } from "../exec/exec.js";
import { registerCatalogCommands } from "../catalog/catalog.js";
import { registerDeliverableCommands } from "../deliverable/deliverable.js";
import { registerScheduleCommands } from "../schedule/schedule.js";
import { registerIndexCommands } from "../docs/index-command.js";
import { registerRegisterCommands } from "../register/register.js";
import { registerRoutineCommands } from "../routine/routine.js";
import { registerJobCommands } from "../job/job.js";
import { registerWatchCommand } from "./watch.js";
import { registerBuildCommand } from "./build.js";
import { registerPlaybookCommands } from "../project/playbook.js";
import { registerWhereCommand } from "./where.js";
import { registerDoctorCommand } from "./doctor.js";
import { registerYamlPagesCommands } from "../docs/yaml-pages-command.js";
import { registerDashboardCommands } from "../dashboard/dashboard.js";
import { registerGradeCommand } from "../grade/grade.js";
import { registerAgentCommands } from "./agent.js";
import { resolveGradingPlanActor } from "../exec/agent-plan.js";
import { runGradeAgent } from "../exec/grade-agent.js";
import {
  createGradeWorktreeRuntime,
  resolveGradeExecutionSetting,
  resolveGradeSameAgentSetting,
} from "../exec/grade-worktree.js";
import { watchGradeStop } from "../exec/grade-stop.js";
import { registerKataCommands } from "../kata/command.js";
import { registerDevcontainerCommands } from "../devcontainer/command.js";
import { registerInitCommand } from "./init.js";
import { registerOrchestratorCommands } from "./orchestrator.js";
import { registerCoordinatorCommands } from "./coordinator.js";
import { registerGitCommand } from "./git.js";
import {
  registerGuardedPushCommand,
  registerPushRangeCommand,
  registerWaitChecksCommand,
} from "./guarded-push.js";
import { registerUpdateCommand } from "./update.js";
import { registerNoticeCommands } from "../notice/command.js";
import {
  registerProjectAddCommand,
  registerProjectMoveCommand,
  registerProjectPrepareCommand,
} from "../project/command.js";
import { registerTestDocsCommands } from "../test-docs/command.js";
import { registerTraceCommands } from "../trace/command.js";

/** CLI の全コマンドを登録し、安定度の印（`[stable]` / `[experimental]`）を付けた program を返す。 */
export function createProgram(): Command {
  const program = new Command();

  program
    .name("specdojo")
    .description("SpecDojo helper CLI")
    .version(specdojoPackageVersion(getOutputLocale(readConfigUnvalidated())));

  registerInitCommand(program);
  registerConfigCommands(program);
  const projectCommand = registerProjectCommands(program);
  registerProjectAddCommand(projectCommand);
  registerProjectPrepareCommand(projectCommand);
  registerProjectMoveCommand(projectCommand);
  registerExecCommands(program);
  registerCatalogCommands(program);
  registerDeliverableCommands(program);
  registerScheduleCommands(program);
  registerIndexCommands(program);
  registerTestDocsCommands(program);
  registerTraceCommands(program);
  registerRegisterCommands(program);
  registerRoutineCommands(program);
  registerJobCommands(program);
  registerWatchCommand(program);
  registerBuildCommand(program);
  registerWhereCommand(program);
  registerDoctorCommand(program);
  registerPlaybookCommands(program);
  registerYamlPagesCommands(program);
  registerDashboardCommands(program);
  registerGradeCommand(program, {
    resolveActor: resolveGradingPlanActor,
    executePlan: runGradeAgent,
    resolveExecution: resolveGradeExecutionSetting,
    resolveSameAgentPolicy: resolveGradeSameAgentSetting,
    worktree: createGradeWorktreeRuntime(),
    watchStop: watchGradeStop,
  });
  registerAgentCommands(program);
  registerKataCommands(program);
  registerDevcontainerCommands(program);
  registerOrchestratorCommands(program);
  registerCoordinatorCommands(program);
  registerGitCommand(program);
  registerGuardedPushCommand(program);
  registerPushRangeCommand(program);
  registerWaitChecksCommand(program);
  registerUpdateCommand(program);
  registerNoticeCommands(program);

  applyStabilityLabels(program);
  installAgentRoleGuard(program);
  return program;
}
