import type { Command } from "commander";
import {
  runNightlyIntegrationTests,
  type NightlyIntegrationTestsOptions,
} from "../orchestrator/nightly-integration-tests.js";

export function registerNightlyIntegrationTestsCommand(orchestrator: Command): void {
  orchestrator
    .command("integration-tests")
    .description("Run the full integration test suite and write a morning report")
    .option("--project <projectId>", "Project id in specdojo.config.json")
    .option("--scheduled-at <iso>", "Scheduled time recorded in the report")
    .option("--repo <name>", "Run the suite of this declared repository (projects.<id>.repos)")
    .action(async (options: NightlyIntegrationTestsOptions) => {
      await runNightlyIntegrationTests(options);
    });
}
