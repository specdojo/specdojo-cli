import type { TranslatedMessages } from "../../shared/messages.js";
import type { ja } from "./ja.js";

export const en = {
  "common.none": "none",

  "dashboard.heading": "Coordinator {coordinator} ({collectedAt}, overdue as of {today})",
  "dashboard.refs": "{count} ({refs})",
  "dashboard.column.overdue": "overdue",
  "dashboard.column.blocked": "blocked by dependency",
  "dashboard.column.inbox": "inbox",

  "plan.title": "Execution plan for {date}",
  "plan.description": {
    one: "Plan of the item to grant autopilot on {date} ({count} item)",
    other: "Plan of the items to grant autopilot on {date} ({count} items)",
  },
  "plan.section": "Decision",
  "plan.column.order": "Order",
  "plan.column.reason": "Reason",
  "plan.column.difficulty": "Difficulty",
  "plan.collectedAt": "`coordinator collect` ran at: {time}",
  "plan.readCommits": "Commits read for {project} ({repository}): {commits}",
  "plan.unreadable": "Could not read {project} ({repository}): {reason}",

  // Screens of `config scaffold --coordinator`.
  "scaffold.configMissing": "No config found: {path}. Run npx specdojo init first",
  "scaffold.providerRequired":
    "Pass the provider that runs the coordinator with --provider ({supported}). Nothing was written",
  "scaffold.providerUnsupported":
    "Provider {provider} cannot run the coordinator, because there is no template that restricts its permissions. Nothing was written. Supported providers: {supported}",
  "scaffold.projectRequired":
    "Pass the coordinator project with --project. Nothing was written. It is not taken from the current branch or current_project, because a wrong choice would make another project the coordinator",
  "scaffold.unknownProject":
    "Project {project} is not in the config. Nothing was written. Run npx specdojo project add --project {project} --name <name> first",
  "scaffold.otherCoordinator":
    "{other} is already the coordinator in this config. Nothing was written. A repository has one place for the skill and the permission settings, so to make {project} the coordinator, first remove coordinator from {other} and every coordinated_by that points to it",
  "scaffold.basePath":
    "The ID or base_path ({path}) of project {project} cannot be written in the permission settings and the launch script. Nothing was written. base_path must be a relative path to a folder inside the repository, with only letters, digits, spaces, '.', '_', '-' and '/'",
  "scaffold.managesRequired":
    "Pass at least one project to manage with --manages <id>. Nothing was written",
  "scaffold.invalid": "The coordinator declaration is invalid. Nothing was written:",
  "scaffold.managedByOther":
    "project {project} already points to another coordinator, {other}, in coordinated_by",
  "scaffold.externalUnreadable":
    "cannot read the config of external_projects.{alias} ({path}), so it is unknown whether it points to this coordinator",
  "scaffold.externalUndeclared":
    "external_projects.{alias} ({path}) does not point to this coordinator. The config of another repository is not rewritten. First add this to its .specdojo/specdojo.config.json:\n{snippet}",
  "scaffold.configUnchanged": "Not changed (the declarations are already complete): {path}",
  "scaffold.docsSiteMissing":
    "{script} was not added, because the documentation site package {name} is not installed. To use it, run npm install --save-dev {name}, and then run this command again",
  "scaffold.nextDocs":
    "Run npm run {script} in the working tree of the coordinator to see the documents of the managed projects and their products in one site (if the script already existed, check that it calls specdojo-docs-site dev).",
  "scaffold.next": "Next steps:",
  "scaffold.nextShared":
    'Review the changes outside {base} (config, package.json, skill, permission settings) and get them into main. In the first setup, the user commits them on main together with the foundation (git add . ":(exclude){base}"). Later, commit them on a branch cut from main, and the user merges it into main.',
  "scaffold.nextProject":
    "Commit the files in {base} (such as the playbook) to the integration branch of {project}. Do not put them in main.",
  "scaffold.nextCollect":
    "Run npx specdojo coordinator collect --project {project} and check that it reads every managed project.",
  "scaffold.nextLaunch": "Launch the coordinator with npm run {script}.",
  "scaffold.nextLaunchCodex":
    "Launch the coordinator with npm run {script}. If Codex asks whether to trust this folder, trust it. Otherwise it does not load the rules that refuse close and push.",
} as const satisfies TranslatedMessages<typeof ja>;
