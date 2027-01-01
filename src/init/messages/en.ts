import type { TranslatedMessages } from "../../shared/messages.js";
import type { ja } from "./ja.js";

export const en = {
  "prompt.language": "Language (ja / en) [{default}]: ",
  "prompt.invalidLanguage": "Answer ja or en: {answer}",
  "prompt.projectId": "Project ID [{default}]: ",
  "prompt.projectName": "Project name [{default}]: ",
  "prompt.register": "Create a project register? [{default}]: ",
  "prompt.nickname": "Your nickname [{default}]: ",
  "prompt.displayName": "Your display name [{default}]: ",
  "prompt.providers": "Orchestrator providers ({providers}) [{default}]: ",
  "prompt.exec": "Delegate work to agents (exec)? [{default}]: ",
  "prompt.devcontainer": "Create a Dev Container? [{default}]: ",
  "prompt.devcontainerPreset": "Dev Container preset (minimal, recommended, full) [recommended]: ",
  "prompt.tmux": "Keep agent sessions running with tmux ({place})? [{default}]: ",
  "prompt.lefthook": "Create Git hooks with lefthook? [{default}]: ",
  "prompt.slidev": "Set up Slidev for kata (deprecated)? [{default}]: ",
  "prompt.yesNo": "Answer yes or no: {answer}",

  "error.unknownProvider": "Unknown provider: {names}. Available: {available}",
  "error.selectProvider": "Select at least one orchestrator provider",
  "error.devcontainerPreset":
    "Invalid Dev Container preset: {value}. Must be minimal, recommended, full, or none",
  "error.projectId": "Invalid project ID: {value}. Expected prj-0001 style",
  "error.projectName": "Project name must not be empty",
  "error.nickname":
    "Invalid nickname: {value}. Use only lowercase letters, digits, _ and -, starting with a letter or digit",
  "error.displayName": "Display name must not be empty",
  "error.execProvider": "--exec requires at least one --provider",

  "config.unreadable":
    "Stopped before writing anything: {path} cannot be read as a config. Fix its JSON and projects, or move the file away to create a new one, then run the command again.",
  "config.unknownProject":
    "Stopped before writing anything: project {project} is not in {path}. Configured projects: {known}. Pass one of them to --project, or add {project} to projects in the config, then run the command again.",
  "config.catalogPathMissing":
    "Stopped before writing anything: project {project} has no catalog_path. In {path}, add catalog_path (for example 010-deliverables-catalog) to projects.{project}, then run the command again.",
  "config.pathMissing": "Skipped (not configured): {key} of projects.{project}",
  "nickname.notInRoster":
    'Warning: the saved nickname "{nickname}" is not in the human member roster (members: {known}), so later commands will stop. Choose a name in the roster with `npx specdojo config set-user --nickname <name>`, or add "{nickname}" to {path}.',
  "nickname.notSaved":
    'Warning: could not save the nickname "{nickname}" in the local config: {reason}. Save a name in the roster with `npx specdojo config set-user --nickname <name>`.',

  "screen.default": "Using default: {label}",
  "validation.included": "Included parent validation: {id} (npm run {script})",
  "validation.scriptMissing":
    'Skipped parent validation: {id} (package.json script "{script}" was not found)',
  "validation.unsupported":
    "Skipped parent validation: {id} (validation ID is not supported by specdojo init)",
  "validation.omitted":
    "Omitted pipeline.parent_validations: no supported npm scripts were found in package.json. After you add scripts, apply them with npx specdojo config scaffold --parent-validations.",

  "execSettings.added": "(added under: {places})",
  "execSettings.routingKept":
    "Existing assignments were not changed. Choose the difficulties for this provider in routing of {path}.",
  "execSettings.agentsMissing":
    "{provider} was left out of the assignments by difficulty (routing of {defaults}): the roster {roster} has no regular agent for: {missing}.",
  "execSettings.agentsMissingKept":
    "{provider} was not added to the assignments by difficulty (routing of {defaults}): the roster {roster} has no regular agent for: {missing}. Existing assignments were not changed.",
  "execSettings.agentsMissingFix":
    "To give work to {provider}, add the missing agents to {roster} and name them in routing of {defaults}. To use another provider, add it with npx specdojo config scaffold --provider <name> and name its agents in routing.",
  "execSettings.execStepOmitted":
    "The next steps do not show how to run an item with an agent, because {provider}, the first selected provider, lacks these agents.",
  "execSettings.cannotEdit":
    "Stopped before writing the roster and launch settings: {path} cannot be changed while keeping its comments and style: {reason}. Add the following by hand.\n{snippet}",
  "execSettings.defaultsMissing":
    "{path} does not exist. Create it first with npx specdojo init --exec --provider <name>.",

  "lockfile.updating": "Adding the new package.json dependencies to {path} ({command})...",
  "lockfile.updated": "Updated: {path} (added {count} entries; existing versions are unchanged)",
  "lockfile.kept":
    "Warning: left {path} unchanged: {reason}. It does not match package.json, so npm ci will fail. Run npm install on the host before you create the Dev Container.",
  "lockfile.oldFormat":
    "it uses the old format (lockfileVersion 1), and an update rewrites all of it",
  "lockfile.wouldChange": "an update would change {count} existing entries ({entries})",
  "lockfile.notAdded": "npm did not add these dependencies: {names}",

  "next.lockfile":
    "Run npm install on the host so that package-lock.json matches package.json (before you create the Dev Container; otherwise npm ci in the container fails).",
  "next.bootstrap":
    "Next steps:\n  1. Run {command} (do not commit yet)\n  2. The orchestrator starts configuration from stage 0 of orchestrator brief (project ID and name, then other settings as needed).\n  3. When the orchestrator asks, review the project settings and the files created by specdojo init, and commit them on main together.",
  "next.title": "Next steps:",
  "next.orchestrator": "Run {command} and create the first register item.",
  "next.firstItem": "Create the first register item.",
  "next.exec":
    "To run an item without the orchestrator: npx specdojo exec run --register <id> --executor-by {executor} --reporter-by {reporter}",
  "next.commit": "Review and commit the files created by specdojo init.",
  "next.commitShared":
    'Review and commit the shared settings and foundation (the documents in {base} stay out of main): git add . ":(exclude){base}" && git commit -m "chore: initialize SpecDojo project"',
  "next.commitProject": "Commit the documents in {base} on {branch}.",
  "next.branch":
    "Create the integration branch {branch} and switch to it: {command} (the orchestrator can also create it in the conversation).",
  "next.catalog":
    "When you start creating deliverables, configure catalog_path in .specdojo/specdojo.config.json and run npx specdojo catalog scaffold (see {url}).",
  "next.environment": "Environment:",

  "environment.doctor": "Check prerequisites: npx specdojo doctor{flags}",
  "environment.devcontainer":
    "Open the repository in the Dev Container (VS Code: Dev Containers: Reopen in Container, or devcontainer up --workspace-folder .).",
  "environment.remoteHost":
    "To keep sessions on an always-on host, copy .devcontainer/remote-host/specdojo-tmux.sh.sample to ~/bin/specdojo-tmux.sh on the host; it runs {script} (see {url}).",
  "environment.wsl":
    "On WSL, keep the repository under your Linux home (not /mnt/c) for speed and file permissions.",
  "environment.localTmux":
    "Start or attach the tmux session on {os}: bash {script} (detach with Ctrl-b d).",
  "environment.thisMachine": "this machine",

  "members.title": "Member Definition: {project}",
  "roles.title": "Role Definition: {project}",

  "catalog.title": "{project} Deliverables Catalog",
  "catalog.group": "Deliverables",
  "catalog.overview": "Manages the deliverables for {name}.",
} as const satisfies TranslatedMessages<typeof ja>;
