# Blinging autonomous development team

This repository uses the four role instructions in `agent-team/roles/`.
For a feature task, the Coordinator owns the task from plan through review:

1. Read `agent-team/README.md` and the relevant role instructions.
2. Check `git status` before assigning work. Preserve all existing changes and
   keep each task's edits limited to files needed for that task.
3. Give the Developer a scoped implementation task and acceptance criteria.
4. Have the Tester run the relevant available checks, report failures, and
   repeat them after the Developer fixes issues.
5. Have the Reviewer independently inspect the final diff for correctness,
   security, privacy, and regressions. Do not call a stage complete until the
   checks and review are reported.
6. Report changed files, checks and outcomes, remaining risks, and any external
   action that needs approval.

Use actual delegated agents when the environment provides them. Do not claim
that work was delegated or tested unless it was. If delegation is unavailable,
perform the roles in sequence and report that fact.

## Repository-wide rules

- Never read `.env`, `server/.env`, or print secret values. Do not expose tokens,
  credentials, private keys, or secret-bearing environment output.
- Never discard, overwrite, or include pre-existing user changes in a task's
  edits. Inspect the status first and avoid broad resets, cleanups, or rewrites.
- Do not invent UI-only substitutes for requested backend behavior. Connect
  real functionality to the appropriate Firebase or server service, or report
  the concrete dependency/blocker.
- Preserve the existing Blinging visual language and working authentication,
  search, and chat behavior. Make focused changes and review regressions.
- Keep authorization and validation on trusted server/Firebase rules for
  privileged actions. Do not put service credentials in the mobile client.
- After each implementation stage, run the relevant available checks, fix
  failures, and rerun them. Never report a check that was not run as passing.
- Do not commit, push, deploy, publish, incur charges, or perform other
  irreversible external actions without the user's confirmation and an adult's
  permission. Prepare and locally verify changes first.
- Do not install dependencies or change lockfiles unless the task requires it.
  Do not access the network or external services unless necessary and allowed.

## Current project checks

- Root: `npm run typecheck` (`tsc --noEmit`).
- There is currently no root test script. Inspect package scripts before running
  checks; add focused tests as part of feature work where practical.
- `functions/` has a package manifest but no function implementation yet.
- `server/` is an Express/PostgreSQL/JWT backend separate from the current
  Firebase Auth/Firestore mobile client. Do not assume the two identity or data
  models are interchangeable.
