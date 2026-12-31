import type { TranslatedMessages } from "../../shared/messages.js";
import type { ja } from "./ja.js";

export const en = {
  "config.missing": "No config found: {path}. Run npx specdojo init first",
  "add.exists":
    "Project {project} is already in the config. Nothing was written. To continue preparing it, run npx specdojo project prepare --project {project}",
  "add.aliasExists":
    "The project ID {project} is already an alias in external_projects. Nothing was written. Choose another ID",
  "add.repoFormat": "Invalid --repo: {value}. Use <name>=<path>",
  "add.repoBranchFormat": "Invalid --repo-branch: {value}. Use <name>=<branch>",
  "add.repoTwice": "{option} names the same repository twice: {name}",
  "add.repoBranchUnknown": "--repo-branch names {name}, but there is no --repo for it",
  "add.invalid": "Some values cannot be written to the config. Nothing was written:",
  "add.repoMissing": "Product repository {name} does not exist: {path} ({root})",
  "add.repoNotGit":
    "The path of product repository {name} is not the top level of a Git repository: {path} ({root})",
  "add.repoBranchMissing":
    "Product repository {name} has no local branch {branch} ({root}). Create the branch or pass another integration target",
  "add.repoNoBranch":
    "No integration target is written for repository {name}. Each run integrates into the branch checked out at that time. To fix it, set integration_branch of {name} under repos in the config",
  "add.externalSameId":
    "WARN: the ID {project} also exists in the repository of external_projects.{alias} ({path}). A commit with Refs: {project}:PJR-XXXX would not tell which one it means. Consider another ID before you continue",
  "add.externalUnreadable":
    "The config of external_projects.{alias} ({path}) cannot be read, so only its declared project_id was compared",
  "add.planned": "[dry-run] Would add project {project} to the config:",
  "add.next": "Next steps:",
  "add.nextCommit":
    "Review the changes and get them into main. In the first setup, add every project first; the user then commits them on main together with the foundation. Later, commit them on a branch cut from main, and the user takes them into main.",
  "add.nextPrepare":
    "Once they are in main, run npx specdojo project prepare --project {project} to prepare the integration branch, working tree, member roster and register.",
  "prepare.unknownProject":
    "Project {project} is not in the config ({path}). Run npx specdojo project add --project {project} --name <name> first",
  "prepare.notGit": "Not a Git repository: {path}",
  "prepare.noCommit":
    "There is no commit yet. Make the first commit, which the integration branch starts from, and run this again",
  "prepare.startPointMissing": "Cannot find {ref} given to --start-point",
  "prepare.startWithoutProject":
    "The config in {ref} has no project {project}. Nothing was created. Commit the config change, take it into {ref}, and run this again. If your config lives on another branch, choose the start with --start-point <ref>",
  "prepare.branchWithoutProject":
    "The config in the integration branch {branch} has no project {project}. Nothing was created. Merge the branch that has it (such as main) into {branch}, and run this again",
  "prepare.worktreeMissing":
    "The working tree of {branch} is registered at {path}, but the folder is missing. Restore it, or remove the registration with git worktree prune, and run this again",
  "prepare.pathTaken":
    "Something else already exists at {path}, the place for the working tree. Nothing was created. Pass another place with --worktree-path <path>",
  "prepare.pathWithoutWorktree": "--worktree-path cannot be used with --no-worktree",
  "prepare.nicknameMissing":
    "The nickname for the member roster is not known. Nothing was created. Pass --nickname <name>",
  "prepare.nicknameDiffers":
    '--nickname "{nickname}" differs from "{saved}" saved in the local config. Nothing was created. Commands stop in the working tree when the saved name is not in the roster. Omit --nickname to create the roster, and add other people to it by hand',
  "prepare.nicknameNotSaved":
    'WARN: could not save the nickname "{nickname}" in the local config: {reason}',
  "prepare.branchExists": "Integration branch: already exists: {branch}",
  "prepare.branchCreated": "Integration branch: created: {branch} (from {start})",
  "prepare.branchPlanned": "[dry-run] Would create the integration branch: {branch} (from {start})",
  "prepare.currentCommit": "the current commit",
  "prepare.worktreeExists": "Working tree: already exists: {path}",
  "prepare.worktreeCreated": "Working tree: created: {path}",
  "prepare.worktreePlanned": "[dry-run] Would create the working tree: {path}",
  "prepare.worktreeOmitted": "Working tree: not created (--no-worktree)",
  "prepare.files": "Member roster and register ({path}):",
  "prepare.filesPending":
    "Member roster and register: not created yet, because {branch} is not checked out in any working tree",
  "prepare.pathUnset": "Not created (not in the config): {key} of projects.{project}",
  "prepare.next": "Next steps:",
  "prepare.nextSwitch":
    "Switch with git switch {branch}, then run npx specdojo project prepare --project {project} --no-worktree again.",
  "prepare.nextCommit": "In {path}, review these files and commit them on {branch}: {files}",
  "prepare.nextInstall": "In {path}, run {command} to install the dependencies.",
  "prepare.nextSync":
    "sync is enabled. After main and {branch} are pushed to {remote} with the user's approval, run npx specdojo register branch-push --project {project} in {path} to create and push the sync branches.",
  "prepare.nextBrief":
    "In {path}, run npx specdojo orchestrator brief to see what is left to prepare.",
} as const satisfies TranslatedMessages<typeof ja>;
