import type { Command } from "commander";
import { runDoctorCommand, type DoctorOptions } from "../doctor/doctor.js";

export function registerDoctorCommand(program: Command): void {
  program
    .command("doctor")
    .description("Check the prerequisites for the chosen environment (Dev Container / local, tmux)")
    .option("--devcontainer", "Check Docker and the Dev Container CLI", false)
    .option("--tmux", "Check tmux", false)
    .action(async (options: DoctorOptions) => {
      await runDoctorCommand(options);
    });
}
