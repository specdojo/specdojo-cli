_FRONTMATTER_

# Edit Result

This human task creates the scaffold of the deliverable and fills in the context. No plan is generated, and the state is recorded with claim / complete. Look up the `targets` of the frontmatter in the deliverable catalog to confirm the target.

1. Create the scaffold of the target deliverable with `specdojo deliverable scaffold --project <project-id> --target <doc-id>`. An existing file is not overwritten. Do not specify `--force`.
2. Where it is needed in the text of the target, add `_CONTEXT_:` and fill in the fixed premises, the constraints, and the scope of the investigation and selection you delegate. Example: `_CONTEXT_: Keep the existing API, and investigate and propose candidates for the authentication method.`
3. Record the target file and the context you filled in below, and complete the task with `specdojo exec complete --project <project-id> --task <task-id> --by <human>`. The agent that follows reflects the context in the draft text in its draft task.

## 1. Work done

_TODO_: Record whether you created the scaffold, and the context you filled in.

## 2. Changed files

_TODO_: Record the path of each deliverable for which you created the scaffold or filled in the context.

## 3. Handoff

_TODO_: Record the premises, the delegated scope, and the matters to check that you pass to the draft that follows (delete this if there is nothing).

_APPROACH_SECTION_
