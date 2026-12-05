# Issue tracker: GitHub

Issues and specs for the **ScholarBot** repo live as GitHub issues in
`Jame2026/ScholarBot`. Use the `gh` CLI for all operations.

> **Prerequisite:** `gh` must be installed and authenticated
> (`gh auth login`, or export `GH_TOKEN`). This repo's automation runs with approvals
> disabled, so authentication must be done once by a human before any skill that files or
> reads issues will work. `gh repo view` printing the project from the repo root is the
> proof that setup is complete.

## Conventions

- **Create an issue**: `gh issue create --title "..." --body "..."`. Use a heredoc for
  multi-line bodies.
- **Read an issue**: `gh issue view <number> --json number,title,body,labels,comments`.
- **List issues**:
  `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'`
  with appropriate `--label` and `--state` filters.
- **Sub-issue of a parent**: `gh issue create --parent <parent> ...`, or
  `gh issue edit <parent> --add-sub-issue <child>`. Older `gh`:
  `gh api --method POST repos/<owner>/<repo>/issues/<parent>/sub_issues -F sub_issue_id=<child-db-id>`.
  Without sub-issues, put `Part of #<parent>` at the top of the child body.
- **Blocking**: use GitHub's native issue dependencies. Add an edge with
  `gh issue create --blocked-by <n>,<n>` or `gh issue edit <child> --add-blocked-by <blocker>`.
  Older `gh`:
  `gh api --method POST repos/<owner>/<repo>/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`,
  where `<blocker-db-id>` is the blocker's **database id**
  (`gh api repos/<owner>/<repo>/issues/<n> --jq .id`), not the `#number` or `node_id`.
  Where dependencies are unavailable, fall back to `Blocked by: #<n>, #<n>` at the top of the
  child body. A ticket is unblocked when every blocker is closed.
- **Count open blockers**:
  `gh api repos/<owner>/<repo>/issues/<n> --jq .issue_dependencies_summary.blocked_by`
  (0 means startable). `gh issue view <n> --json blockedBy` also lists closed blockers, so
  filter: `--jq '[.blockedBy.nodes[] | select(.state == "OPEN")] | length'`.
- **Comment on an issue**: `gh issue comment <number> --body "..."`.
- **Apply / remove labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`.
- **Close**: post the explanation with `gh issue comment`, then `gh issue close`. On an
  already-closed issue, `gh issue close --comment` drops the comment and still exits 0.

Infer the repo from `git remote -v`; `gh` does this automatically when run inside a clone.
Before the first `gh issue create` of a session, confirm the target with
`gh repo view --json nameWithOwner` — in a fork, `gh` can default to the upstream parent.

## Repo-specific issue conventions

These follow `CONVENTIONS.md` §15 (PR and review expectations) so issues carry enough context
to act on:

- **Payment, subscription-state, and access-control work** must name the affected module
  (`billing`, `payments`, `telegram`) and state which tests will prove the change. These need a
  second reviewer.
- **Migration issues** must say whether the change is destructive and what the rollback is.
  Destructive changes need an explicit data-safety note.
- **Prompt or model changes** must include the eval plan (`tests/evals/`) and the expected
  `prompt_version` bump (`SCH-REPO-005`).
- **Quality-gate issues** reference the `scholarscan` rule ID (for example `SCH-PAY-003`) so the
  finding, its rationale, and its fixture are all traceable.

## Pull requests as a triage surface

**PRs as a request surface: no.**

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as tickets.

- **Map**: a single issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog
  body. `gh issue create --label wayfinder:map`.
- **Child ticket**: linked to the map as a GitHub sub-issue. Where sub-issues aren't enabled,
  add the child to a task list in the map body and put `Part of #<map>` at the top of the child
  body. Labels: `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). Once claimed, the
  ticket is assigned to the driving dev.
- **Frontier query**: list the map's open sub-issues with no assignee and no open blocker, in
  map order; the first wins.
  `gh api --paginate repos/{owner}/{repo}/issues/<map>/sub_issues --jq '.[] | select(.state == "open" and (.assignees | length) == 0 and .issue_dependencies_summary.blocked_by == 0) | "#\(.number) \(.title)"'`.
- **Claim**: `gh issue edit <n> --add-assignee @me`, the session's first write.
- **Resolve**: `gh issue comment <n> --body "<answer>"`, then `gh issue close <n>`, then append a
  context pointer to the map's Decisions-so-far.
