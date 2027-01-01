# anythingllm-embed — agent orientation

## Pull requests must reach `lexppia`

Merged is not the same as shipped: a PR whose base is another feature branch
merges into that branch and never reaches `lexppia`.

- Open every PR against `lexppia` (`gh pr create -R CarlosForriol/anythingllm-embed --base lexppia`).
  Do not stack PRs unless the user asks; if you do, say so in the PR and
  retarget it to `lexppia` before it is merged.
- Before saying a PR is ready to merge, check its base:
  `gh pr view <n> -R CarlosForriol/anythingllm-embed --json baseRefName`.
- After the merge, confirm the change landed: `git fetch origin`, then
  `git merge-base --is-ancestor <merge commit> origin/lexppia`
  (`gh pr view <n> -R CarlosForriol/anythingllm-embed --json mergeCommit`). If it did not, tell the
  user and open a PR that brings it into `lexppia`.
- Delete the branch or worktree only after that check.
