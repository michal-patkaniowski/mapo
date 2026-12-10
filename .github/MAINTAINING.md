# Maintaining

Settings that GitHub only enforces on public repositories (or paid plans) are kept here so they can be applied in one go
when the repository goes public. Replace `OWNER/REPO` below.

```bash
R=OWNER/REPO

# 1. Pull requests + green CI required on the default branch; force-push and deletion blocked; repository admins may bypass
gh api -X POST repos/$R/rulesets --input .github/rulesets/main.json

# 2. Workflows from first-time fork contributors need approval, and the default token is read-only
gh api -X PUT repos/$R/actions/permissions/fork-pr-contributor-approval -f approval_policy=all_external_contributors
gh api -X PUT repos/$R/actions/permissions/workflow -f default_workflow_permissions=read -F can_approve_pull_request_reviews=false

# 3. Private vulnerability reporting (SECURITY.md points at it)
gh api -X PUT repos/$R/private-vulnerability-reporting
```

Notes

- The required check is named `ci`; it is the aggregate job in `.github/workflows/ci.yml`, so changing the test matrix does not break the rule.
- Never use `pull_request_target` in a workflow here: it would run fork code with repository secrets.
- A feature map names commits by hash. "Rebase and merge" and "Squash" on GitHub create new commits, so write (or re-point) the map after merging, or the hashes will not exist on `main`. A fast-forward or a plain merge commit keeps them.
- Do not give write access to people you do not want merging; contributors work from forks.
