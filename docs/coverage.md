# GitHub API coverage

The typed registry currently contains **216 operations across 11 domains**. These counts are read from the current source modules; unimplemented namespaces are explicitly classified below. Generic REST/GraphQL are transport fallbacks, not typed coverage.

This document tracks typed operations implemented by this package. Generic REST and GraphQL remain available for documented endpoints without a typed operation.

## Roadmap status and typed coverage boundary

The current registry exposes **216 typed operations in 11 namespaces**. The count is the sum of operation definitions currently registered by `createGitHubClient`; generic REST/GraphQL requests do not count as typed operations. This is not a claim of full GitHub API or `gh` CLI parity.

| Roadmap issue | Domain | Status in this package | Closest `gh` command family | Remaining work / boundary |
|---:|---|---|---|---|
| #27 | Repositories | **Built-in — 46 operations** | `gh repo` | Repository, ref, content, collaborator, key, autolink and branch-protection surfaces. Full administration/security configuration is not included. |
| #28 | Issues | **Built-in — 39 operations** | `gh issue` | Issue, comment, label/assignee assignment, reaction, hierarchy, dependency and issue-type surfaces. Milestone resource CRUD is not included. |
| #29 | Pull requests | **Built-in — 26 operations** | `gh pr` | Pull request lifecycle, files, commits, diff/patch, review requests, head checks and GraphQL lifecycle helpers. |
| #30 | Reviews and review comments | **Built-in — 13 operations** | `gh pr` | Inline comments, review threads, reactions, dismissal and thread resolution. Overall review submission/requested-reviewer operations stay in Pull requests. |
| #31 | Search | **Built-in — 6 operations** | `gh search` | Repository, code, issue, pull request, commit and public-user search; not a full Users domain. |
| #32 | Actions | **Built-in — 28 operations** | `gh run`, `gh workflow` | Workflows, runs, jobs, attempts, logs, artifacts and selected approvals/deployment-review actions. No Actions secrets/variables namespace. |
| #33 | Discussions | **Built-in — 15 operations** | No one-to-one command; generic `gh api` | GraphQL discussion/category/comment/answer/reaction operations. |
| #34 | Gists | **Generic-only; planned** | `gh gist` | No typed Gists namespace or registered gist operations. Generic REST may call supported gist endpoints. |
| #35 | Releases and assets | **Generic-only; planned** | `gh release` | No typed release or release-asset lifecycle namespace. Generic REST can address supported release endpoints; binary upload still uses the configured upload client. |
| #36 | Projects V2 | **Built-in — 23 operations; partial** | `gh project` | Core projects, fields, items, links and templates exist. Views, status updates, teams and collaborators remain tracked by #6. Classic Projects is excluded. |
| #37 | Users | **Generic-only; planned** | No complete `gh` family mapping | Public user search exists in Search; no typed user profile, emails, SSH/GPG key or user administration namespace. |
| #38 | Organizations and teams | **Generic-only; planned** | `gh org` | No typed organization/team namespace. Generic REST/GraphQL only where the host exposes the public API. |
| #39 | SSH keys | **Generic-only; planned** | No one-to-one command | No typed user/organization SSH-key operations. |
| #40 | GPG keys | **Generic-only; planned** | No one-to-one command | No typed GPG-key operations. |
| #41 | Actions variables | **Generic-only; planned** | `gh variable` | No typed repository/organization Actions variable namespace. |
| #42 | Actions secrets | **Generic-only; planned** | `gh secret` | No typed secret CRUD or synchronization namespace. Generic access remains subject to GitHub's secrecy/permission model. |
| #43 | Rulesets | **Generic-only; planned** | No complete `gh` family mapping | No typed ruleset API or strongly typed ruleset builders. |
| #44 | Codespaces | **Generic-only; planned** | `gh codespace` | No typed Codespaces namespace. |
| #45 | Notifications | **Generic-only; planned** | `gh notifications` | No typed notification inbox/subscription namespace. |
| #46 | Labels | **Built-in — 5 operations** | `gh api` | Repository label resource list/get/create/update/delete; issue label assignment is in Issues. |
| #52 | Milestones | **Generic-only; planned** | No one-to-one command | Issues can reference milestone numbers, but no typed milestone CRUD/list namespace exists. |
| #53 | Webhooks | **Generic-only; planned** | `gh api` | No typed repository/organization webhook lifecycle or delivery management. |
| #54 | Deployments | **Generic-only; planned** | `gh api` | Actions has selected pending-deployment review operations; no general deployment/status namespace. |
| #55 | Environments and branch policies | **Generic-only; planned** | `gh api` | No typed environment protection-rule or branch-policy namespace. |
| #56 | Checks API | **Built-in — 12 operations** | `gh api` | Check runs/suites, annotations, rerequests and automatic-trigger preferences. Write operations are GitHub App restricted. |
| #57 | Commit statuses | **Built-in — 3 operations** | `gh api` | Legacy combined status, status history and status creation; separate from Checks. |
| #58 | GitHub Packages metadata | **Generic-only; planned** | `gh api` | Package publishing/release automation is not typed GitHub Packages metadata coverage. |
| #59 | Artifact Attestations metadata and bundle access | **Generic-only; planned** | `gh attestation` (not parity) | No typed attestation metadata/bundle access or trust-verification implementation. |

### Additional roadmap gaps

These are not implemented by the current typed registry and remain separate follow-up work:

| Issue | Area | Status |
|---:|---|---|
| #2 | Dependabot alert records | Planned; no typed alert namespace |
| #3 | Code Scanning alerts/autofix | Planned; no typed code-scanning namespace |
| #4 | Secret Scanning alerts, locations and bypass requests | Planned; no typed secret-scanning namespace |
| #5 | Repository/organization security configuration | Planned; current repository operations expose only limited vulnerability-alert and automated-security-fix state/toggles |
| #6 | Remaining Projects V2 operations | Planned; core Projects V2 support is partial |
| #7 | Enterprise and organization/repository administration | Planned; no typed enterprise/admin namespace |
| #8 | Actions secret synchronization | Planned; Actions secrets are not typed |
| #9 | Strongly typed ruleset builders | Planned; no typed rulesets domain |
| #10 | Attestation signature and trust verification | Planned; no verification implementation |
| #11 | Public Copilot and agent-task API audit | Audit required; implement only verified public APIs |
| #12 | `gh status` aggregation and remaining remote CLI parity | Planned; current domains do not provide full status aggregation |
| #13 | Full `gh`, REST, GraphQL and Enterprise coverage audit | Planned; the current package must not be described as complete |

### Meaning of status labels

- **Built-in** means an operation is registered in the current package, exposed through the composed client and included in the MCP catalog. It does not imply the supplied token has permission or that every GitHub host/version supports it.
- **Generic-only** means a caller can attempt the endpoint/query through the generic REST or GraphQL client when that API is public and supported by the configured GitHub host; there is no corresponding typed domain method.
- **Planned** means the rebuild roadmap tracks dedicated typed work that has not been implemented here.
- **Excluded** means deliberately outside the package boundary, rather than a missing public API method.

The closest `gh` family column is an orientation aid only. It does not promise CLI flag parity, identical output, shell behavior, local Git operations, interactive login, or private/undocumented CLI endpoints. Use `gh api` only for public GitHub API capabilities, not for private `gh` implementation details.

## Typed operation to GitHub API mapping

The tables below map the operation groups listed in the domain sections to their REST endpoint families or named GraphQL operations. When a row groups operation names, each name in the group uses the indicated surface; helper functions only construct/encode the path and do not change the route family. REST paths are relative to the configured REST base URL.

| Typed operation group | GitHub API method / endpoint or GraphQL operation |
|---|---|
| `github_issue_get/list/create/update/close/reopen/delete` | REST `GET/POST /repos/{owner}/{repo}/issues`, `GET/PATCH/DELETE /repos/{owner}/{repo}/issues/{issue_number}`; `delete` completes with GraphQL `DeleteIssue` |
| `github_issue_list_comments/create_comment/update_comment/delete_comment` | REST `GET/POST /repos/{owner}/{repo}/issues/{issue_number}/comments`, `PATCH/DELETE /repos/{owner}/{repo}/issues/comments/{comment_id}` |
| `github_issue_list_labels/add_labels/replace_labels/remove_label/remove_all_labels` | REST `GET/POST/PUT/DELETE /repos/{owner}/{repo}/issues/{issue_number}/labels[/{name}]` |
| `github_issue_list_available_assignees/add_assignees/remove_assignees` | REST `GET /repos/{owner}/{repo}/assignees`, `POST/DELETE /repos/{owner}/{repo}/issues/{issue_number}/assignees` |
| `github_issue_lock/unlock`, reactions | REST `PUT/DELETE /repos/{owner}/{repo}/issues/{issue_number}/lock`, `GET/POST /issues/{issue_number}/reactions`, `DELETE /issues/{issue_number}/reactions/{reaction_id}` |
| `github_issue_transfer`, parent/sub-issue and dependency methods | REST `POST /issues/{issue_number}/transfer`, `GET /issues/{issue_number}/parent`, `GET/POST /issues/{issue_number}/sub_issues`, `DELETE /issues/{issue_number}/sub_issue`, `POST /issues/{issue_number}/sub_issues/priority`, `GET /issues/{issue_number}/dependencies/blocked_by`, `GET /issues/{issue_number}/dependencies/blocking`, `POST /issues/{issue_number}/dependencies/blocked_by`, and `DELETE /issues/{issue_number}/dependencies/blocked_by/{issue_id}` |
| `github_issue_pin/unpin`, `github_issue_set_issue_type` | GraphQL mutations `PinIssue`, `UnpinIssue`, `UpdateIssueIssueType`; issue-type discovery uses REST `GET /repos/{owner}/{repo}/issue-types` and `GET /user/issue-types` |
| `github_pull_request_get/list/create/update/close/reopen/merge` | REST `/repos/{owner}/{repo}/pulls[/{pull_number}]` and `/pulls/{pull_number}/merge` |
| `github_pull_request_list_files/list_commits/list_reviews/create_review/request_reviewers/remove_reviewers` | REST `/pulls/{pull_number}/files`, `/commits`, `/reviews`, and `/requested_reviewers` |
| `github_pull_request_get_diff/get_patch` | REST raw response for `GET /pulls/{pull_number}` with the appropriate diff/patch Accept header; body is returned as a raw `Response` |
| `github_pull_request_mark_ready/convert_to_draft/revert/enable_auto_merge/disable_auto_merge` | GraphQL mutations `MarkPullRequestReadyForReview`, `ConvertPullRequestToDraft`, `RevertPullRequest`, `EnablePullRequestAutoMerge`, `DisablePullRequestAutoMerge` |
| `github_pull_request_update_branch` | REST `PUT /repos/{owner}/{repo}/pulls/{pull_number}/update-branch` |
| PR head check/status methods | REST `GET /repos/{owner}/{repo}/pulls/{pull_number}` to resolve the head SHA, then `GET /commits/{sha}/check-runs`, `/status`, or `/check-suites`; merge metadata and status rollup use GraphQL `PullRequestMergeMetadata` and `PullRequestStatusCheckRollup` |
| `github_repository_get/create/update/delete/fork/rename/archive/unarchive/sync_fork` | REST `/repos/{owner}/{repo}`, `POST /user/repos` or `/orgs/{org}/repos`, `POST /forks`, `POST /merge-upstream` |
| repository branches/tags/commits/comparison | REST `GET /branches[/{branch}]`, `GET /tags`, `GET /commits[/{ref}]`, `GET /compare/{base}...{head}` |
| repository refs and content | REST `POST/PATCH/DELETE /git/refs[/{ref}]`, `GET/PUT/DELETE /contents/{path}` |
| repository topics, collaborators, deploy keys, autolinks, languages and contributors | REST `/topics`, `/collaborators[/{username}]`, `/keys[/{key_id}]`, `/autolinks[/{autolink_id}]`, `/languages`, `/contributors` |
| repository branch protection and limited security state | REST `GET/PUT/DELETE /branches/{branch}/protection`, `GET/PUT/DELETE /vulnerability-alerts`, `GET/PUT/DELETE /automated-security-fixes` |
| `github_review_*` comments and reactions | REST `/pulls/{pull_number}/comments`, `/pulls/comments/{comment_id}`, and `/pulls/comments/{comment_id}/reactions[/{reaction_id}]` |
| review dismissal, threads and thread comments | GraphQL `DismissPullRequestReview`, `PullRequestReviewThreads`, `ResolveReviewThread`, `UnresolveReviewThread`, `PullRequestReviewThreadComments`; comment reactions use REST pull-request-comment reaction routes |
| `github_search_repositories/code/issues/pull_requests/commits/users` | REST `GET /search/repositories`, `/search/code`, `/search/issues` (for issues and pull requests), `/search/commits`, `/search/users` |
| `github_label_list/get/create/update/delete` | REST `GET/POST /repos/{owner}/{repo}/labels` and `GET/PATCH/DELETE /repos/{owner}/{repo}/labels/{name}` |
| `github_check_run_*` | REST `/commits/{ref}/check-runs`, `/check-runs/{check_run_id}`, `/check-runs/{check_run_id}/annotations`, `/check-runs/{check_run_id}/rerequest` |
| `github_check_suite_*` | REST `/commits/{ref}/check-suites`, `/check-suites/{check_suite_id}`, `/check-suites/{check_suite_id}/check-runs`, `/check-suites/{check_suite_id}/rerequest`, `/check-suites/preferences` |
| `github_commit_status_get_combined/list/create` | REST `GET /commits/{ref}/status`, `GET /commits/{ref}/statuses`, `POST /statuses/{sha}` |
| `github_actions_*` workflow operations | REST `/actions/workflows[/{workflow_id}]`, workflow `/dispatches`, `/enable`, and `/disable` |
| `github_actions_*` run operations | REST `/actions/runs[/{run_id}]`, `/cancel`, `/rerun`, `/rerun-failed-jobs`, `/force-cancel`, `/approve`, `/approvals`, and `/pending_deployments` |
| `github_actions_*` job and attempt operations | REST `/actions/runs/{run_id}/jobs`, `/actions/jobs/{job_id}`, `/rerun`, and `/actions/runs/{run_id}/attempts/{attempt_number}[/jobs|/logs]` |
| `github_actions_*` artifact/log operations | REST `/actions/artifacts[/{artifact_id}/zip]`, `/actions/runs/{run_id}/artifacts`, `/actions/runs/{run_id}/logs`, `/actions/jobs/{job_id}/logs` |
| `github_discussion_*` | GraphQL operations `DiscussionCategories`, `RepositoryDiscussions`, `RepositoryDiscussion`, `CreateDiscussion`, `UpdateDiscussion`, `DiscussionComments`, `AddDiscussionComment`, `MarkDiscussionCommentAsAnswer`, `UnmarkDiscussionCommentAsAnswer`, `DiscussionReactions`, `AddReaction`, `UpdateDiscussionComment`, `DeleteDiscussionComment`, `RemoveReaction` |
| `github_project_*` | GraphQL operations `OwnerProjects`, `OwnerProject`, `OwnerNodeId`, `CreateProjectV2`, `CopyProjectV2`, `UpdateProjectV2`, `CloseProjectV2`, `DeleteProjectV2`, `ProjectFields`, `CreateProjectV2Field`, `UpdateProjectV2Field`, `DeleteProjectV2Field`, `ProjectItems`, `AddProjectV2Item`, `UpdateProjectV2ItemFieldValue`, `UpdateProjectV2ItemPosition`, `ArchiveProjectV2Item`, `UnarchiveProjectV2Item`, `DeleteProjectV2Item`, `AddProjectV2DraftIssue`, `LinkProjectV2ToRepository`, `UnlinkProjectV2FromRepository`, `MarkProjectV2AsTemplate`, `UnmarkProjectV2AsTemplate` |

### Permission and host limitations

The package does not infer a user's GitHub permissions or guarantee that an operation is available to every token. Required permissions depend on the exact GitHub endpoint and target resource.

| Domain/API family | Permission and host notes |
|---|---|
| Issues, Pull requests, Repositories, Reviews, Labels | GitHub enforces repository/resource access and the endpoint-specific fine-grained token permissions. Reads and writes may require different access. A successful type/schema validation does not imply authorization. |
| Actions | Read methods require repository access and typically `Actions: read`; workflow/run/job writes require `Actions: write`. Pending deployment review additionally requires the caller to be an eligible required reviewer and `Deployments: write`. |
| Checks | Reads require repository access and typically `Checks: read`. Checks API writes are restricted by GitHub to GitHub Apps with `Checks: write`; OAuth Apps and authenticated user tokens cannot create/update/rerequest checks. |
| Commit statuses | Reads require repository pull access (public status can be read anonymously); writes require push access and `Commit statuses: write`. OAuth Apps can use the `repo:status` scope for targeted access. |
| Discussions and Projects V2 | GraphQL schema and feature availability depend on the target repository/organization/user, its settings, and the token's access. Unsupported fields/mutations remain GitHub GraphQL errors. |
| Generic REST/GraphQL | The generic clients do not create new API permissions or bypass endpoint restrictions. The configured host, credential, GitHub plan, API version, and public API support determine the result. |

For Enterprise, all primary endpoints must be configured explicitly. This project tests the client using mocked Fetch and does not maintain a host-version compatibility matrix. Verify GHES version/API availability and organization policy separately. GitHub.com behavior must not be generalized to every Enterprise installation.

## Deliberate exclusions

- **Classic Projects**: retired API surface; Projects V2 is the supported project domain.
- Local Git operations, local repository inspection, shell completion, interactive CLI login, local credential storage, and private/undocumented `gh` services.
- Any API not available on the configured GitHub host or not exposed as a supported public endpoint.
- Unimplemented typed domains and roadmap gaps listed above. Generic access does not change their typed status.


## Domain coverage

| Domain | Typed operations | Coverage |
| --- | ---: | --- |
| Issues | 39 | Issue lifecycle, comments, labels/assignees, locks, reactions, transfer, pinning, milestone references, sub-issues, blocking relationships, and issue types |
| Labels | 5 | Repository label list/get/create/update/delete with bounded pagination and input validation |
| Pull requests | 26 | Pull request lifecycle/merge, files/commits/diff/patch, reviews/reviewers, draft/ready, branch update, revert, auto-merge, and head checks/status |
| Reviews | 13 | Inline review comments, review dismissal, review threads, reactions, and nested thread comments |
| Repositories | 46 | Repository lifecycle, branches/refs/tags/commits, contents, topics, collaborators, deploy keys, autolinks, statistics, branch protection, and security-feature state |
| Search | 6 | Repository, code, issue, pull-request, commit, and user search |
| Actions | 28 | Workflows, runs/jobs, attempts, approvals, deployments, artifacts, and credential-safe log downloads |
| Discussions | 15 | Discussion categories, discussions, comments/replies, accepted answers, and reactions |
| Projects V2 | 23 | Organization/user projects, fields, items, field values, repository links, and templates |
| Checks | 12 | Check runs and suites, annotations, suite runs, rerequests, and automatic-trigger preferences |
| Commit statuses | 3 | Legacy combined status, status history, and status creation |


## Actions

All 28 operations are registered in the canonical operation registry and are available through `github.actions` and `github.operations`.

| Operation | Access | API surface |
| --- | --- | --- |
| `github_actions_list_workflows`, `github_actions_get_workflow`, `github_actions_list_runs`, `github_actions_get_run`, `github_actions_list_jobs`, `github_actions_get_job`, `github_actions_list_run_approvals`, `github_actions_get_pending_deployments`, `github_actions_get_run_attempt`, `github_actions_list_jobs_for_run_attempt`, `github_actions_list_artifacts`, `github_actions_watch_run`, `github_actions_download_artifact`, `github_actions_download_run_logs`, `github_actions_download_job_logs`, `github_actions_download_run_attempt_logs` | Read | Workflow/run/job/attempt/approval/deployment/artifact metadata and downloads |
| `github_actions_dispatch_workflow`, `github_actions_enable_workflow`, `github_actions_disable_workflow`, `github_actions_cancel_run`, `github_actions_rerun`, `github_actions_rerun_failed_jobs`, `github_actions_rerun_job`, `github_actions_approve_run`, `github_actions_review_pending_deployments` | Write | Dispatch, enable/disable, cancel/rerun, fork approval, and pending-deployment review |
| `github_actions_force_cancel_run`, `github_actions_delete_run`, `github_actions_delete_run_logs` | Destructive | Force cancellation and deletion of run metadata or logs |

The domain uses the configured shared REST client and propagates `AbortSignal`. List methods expose GitHub's page-based `per_page` (1-100) and `page` parameters. `watchRun` polls immediately and then at a configurable interval (250-60,000 ms); its default timeout is five minutes and the maximum is ten minutes. Polling stops when the run reaches `completed`, the timeout expires, or the signal is aborted.

Artifact and log download methods return the raw `Response` so the consumer controls streaming and body consumption. They use the shared credential-safe REST download path: GitHub credentials are used for the API redirect request and are not forwarded to the external artifact/log storage host. The caller must consume or cancel the returned response body.

Read operations require repository access and fine-grained GitHub App/PAT credentials need `Actions: read`. Workflow/run/job writes require `Actions: write`; deleting a run or its logs and force-cancelling a run are marked destructive in registry metadata. Pending-deployment review is a separate permission surface: GitHub requires the current user to be a required reviewer and the fine-grained token to have `Deployments: write`; its `comment` field is required by the API. For private repositories, OAuth apps and classic PATs require the `repo` scope. Registry access classifications describe operation impact and do not replace consumer authorization.

Repository/organization Actions secrets and variables remain in their dedicated namespaces. Secret synchronization is outside this domain and remains tracked by #8.

## Checks

All 12 operations are registered in the canonical operation registry and are available through `github.checks.runs`, `github.checks.suites`, and `github.operations`.

| Operation | Access | API surface |
| --- | --- | --- |
| `github_check_run_list_for_ref`, `github_check_run_get`, `github_check_run_list_annotations` | Read | Check run lookup, ref listing, and annotations |
| `github_check_run_create`, `github_check_run_update`, `github_check_run_rerequest` | Write | Check run creation, updates, and reruns |
| `github_check_suite_list_for_ref`, `github_check_suite_get`, `github_check_suite_list_runs` | Read | Check suite lookup, ref listing, and suite run listing |
| `github_check_suite_create`, `github_check_suite_rerequest`, `github_check_suite_update_preferences` | Write | Manual suite creation, reruns, and automatic-trigger preferences |

The domain uses the configured shared REST client and propagates the caller's `AbortSignal`. List methods expose GitHub's `per_page` and `page` parameters (up to 100 items per page); annotation writes are limited to 50 per check-run update, and column ranges are accepted only for single-line annotations.

GitHub restricts Checks API write operations to GitHub Apps with the repository `Checks: write` permission. OAuth Apps and authenticated user tokens cannot perform these writes. Read operations require repository access; GitHub App tokens need `Checks: read`. Access labels are registry metadata and do not replace consumer authorization.



## Legacy Commit Statuses

All three legacy Commit Statuses operations are registered in the canonical operation registry and are available through `github.commitStatuses` and `github.operations`.

| Operation | Access | API surface |
| --- | --- | --- |
| `github_commit_status_get_combined` | Read | Combined commit status and latest context values |
| `github_commit_status_list` | Read | Individual status history, newest first |
| `github_commit_status_create` | Write | Create a status context for a commit |

Both read methods support GitHub's `per_page` (1-100) and `page` parameters. The combined-status endpoint also paginates its embedded `statuses` collection. Creating a status supports the legacy `error`, `failure`, `pending`, and `success` states; `target_url` and `description` may be null, and `description` is limited to 140 characters.

Commit Statuses are distinct from the Checks API: they expose four legacy states and context strings, while Checks provide check runs, suites, annotations, and richer lifecycle data. Reads require repository pull access (or no authentication for public repositories). Fine-grained personal access tokens and GitHub App tokens require the repository `Commit statuses: read` permission. Writes require push access and `Commit statuses: write`; OAuth Apps may use the `repo:status` scope for targeted status access.


## Issues

All 39 operations are registered in the canonical operation registry and are available through `github.issues` and `github.operations`.

| Operation | Access | API surface |
| --- | --- | --- |
| `github_issue_get`, `github_issue_list` | Read | Issue lookup and repository listing |
| `github_issue_create`, `github_issue_update`, `github_issue_close`, `github_issue_reopen` | Write | Issue lifecycle |
| `github_issue_delete` | Destructive | GraphQL issue deletion |
| `github_issue_list_comments` | Read | Conversation comments |
| `github_issue_create_comment`, `github_issue_update_comment` | Write | Comment creation and editing |
| `github_issue_delete_comment` | Destructive | Comment deletion |
| `github_issue_list_labels` | Read | Issue label listing |
| `github_issue_add_labels`, `github_issue_replace_labels`, `github_issue_remove_label`, `github_issue_remove_all_labels` | Write | Issue label assignment |
| `github_issue_list_available_assignees` | Read | Repository assignable-user listing |
| `github_issue_add_assignees`, `github_issue_remove_assignees` | Write | Issue assignee assignment |
| `github_issue_lock`, `github_issue_unlock` | Write | Conversation locking |
| `github_issue_list_reactions` | Read | Reaction listing |
| `github_issue_add_reaction`, `github_issue_delete_reaction` | Write | Reaction changes |
| `github_issue_transfer` | Write | Issue transfer |
| `github_issue_pin`, `github_issue_unpin` | Write | Repository issue pinning |
| `github_issue_get_parent`, `github_issue_list_sub_issues`, `github_issue_list_blocked_by`, `github_issue_list_blocking` | Read | Parent/child and dependency lookup |
| `github_issue_add_sub_issue`, `github_issue_remove_sub_issue`, `github_issue_reprioritize_sub_issue`, `github_issue_add_blocked_by`, `github_issue_remove_blocked_by` | Write | Sub-issue ordering and dependency changes |
| `github_issue_list_issue_types_for_repository`, `github_issue_list_available_issue_types` | Read | Issue-type discovery |
| `github_issue_set_issue_type` | Write | Issue-type assignment |

Repository label and milestone resource CRUD remains in their own domains. This namespace only applies labels to issues and assigns milestone references. Issue creation/update may reference a milestone number; milestone resource CRUD remains in the dedicated milestones domain. Issue listing returns a discriminated `GitHubIssueListItem` union, preserving pull-request markers returned by GitHub.

## Pull requests

All 26 operations are registered in the canonical operation registry and are available through `github.pullRequests` and `github.operations`.

| Operation names | Access | Coverage |
|---|---|---|
| `github_pull_request_get`, `github_pull_request_list` | Read | Pull request lookup and paginated listing |
| `github_pull_request_create`, `github_pull_request_update`, `github_pull_request_close`, `github_pull_request_reopen` | Write | Pull request lifecycle |
| `github_pull_request_merge` | Destructive | Merge with merge, squash, rebase, and optional expected head SHA |
| `github_pull_request_list_files`, `github_pull_request_list_commits` | Read | Paginated changed-file and commit collections |
| `github_pull_request_get_diff`, `github_pull_request_get_patch` | Read | Unified diff and patch text |
| `github_pull_request_list_reviews` | Read | Overall submitted reviews |
| `github_pull_request_create_review`, `github_pull_request_request_reviewers`, `github_pull_request_remove_reviewers` | Write | Review submission and requested reviewer management |
| `github_pull_request_mark_ready`, `github_pull_request_convert_to_draft` | Write | Draft/ready transitions through GraphQL |
| `github_pull_request_update_branch`, `github_pull_request_revert` | Write | Update branch and create revert pull request |
| `github_pull_request_enable_auto_merge`, `github_pull_request_disable_auto_merge` | Write | Auto-merge lifecycle through GraphQL |
| `github_pull_request_list_check_runs`, `github_pull_request_get_commit_status`, `github_pull_request_list_check_suites` | Read | Head SHA check runs, combined commit status, and check suites |
| `github_pull_request_get_merge_metadata`, `github_pull_request_list_status_check_rollup_contexts` | Read | GraphQL merge metadata and paginated status rollup contexts |

The namespace uses the configured REST and GraphQL clients and the shared operation registry. REST collection methods use bounded pagination. Inline review threads, comments, reactions, and thread resolution are deliberately excluded and belong to the separate Reviews domain (#30).


## Repositories

All 46 operations are registered in the canonical operation registry and are available through `github.repositories` and `github.operations`.

| Operation names | Access | Coverage |
|---|---|---|
| `github_repository_get`, `github_repository_list_for_authenticated_user`, `github_repository_search` | Read | Repository lookup, authenticated-user listing, and repository search |
| `github_repository_create`, `github_repository_update`, `github_repository_rename`, `github_repository_fork`, `github_repository_archive`, `github_repository_unarchive`, `github_repository_sync_fork` | Write | Repository creation, settings, rename, fork, archive state, and fork synchronization |
| `github_repository_delete` | Destructive | Permanent repository deletion |
| `github_repository_list_branches`, `github_repository_get_branch`, `github_repository_list_tags`, `github_repository_list_commits`, `github_repository_get_commit`, `github_repository_compare` | Read | Branches, tags, commits, and comparisons |
| `github_repository_create_branch`, `github_repository_create_ref`, `github_repository_update_ref` | Write | Branch and Git ref creation or update |
| `github_repository_delete_ref` | Destructive | Git ref deletion |
| `github_repository_get_content` | Read | File and directory contents |
| `github_repository_create_or_update_file` | Write | Repository file creation and update |
| `github_repository_delete_file` | Destructive | Repository file deletion |
| `github_repository_get_topics` | Read | Repository topic lookup |
| `github_repository_replace_topics` | Write | Replace repository topics |
| `github_repository_list_collaborators`, `github_repository_list_deploy_keys`, `github_repository_list_autolinks`, `github_repository_get_languages`, `github_repository_list_contributors` | Read | Collaborators, deploy keys, autolinks, languages, and contributors |
| `github_repository_add_collaborator`, `github_repository_add_deploy_key`, `github_repository_create_autolink` | Write | Collaborator, deploy-key, and autolink additions |
| `github_repository_remove_collaborator`, `github_repository_delete_deploy_key`, `github_repository_delete_autolink` | Destructive | Collaborator, deploy-key, and autolink removal |
| `github_repository_get_branch_protection` | Read | Branch protection lookup |
| `github_repository_update_branch_protection` | Write | Branch protection replacement |
| `github_repository_delete_branch_protection` | Destructive | Remove branch protection |
| `github_repository_are_vulnerability_alerts_enabled`, `github_repository_are_automated_security_fixes_enabled` | Read | Vulnerability-alert and Dependabot security-fix state |
| `github_repository_enable_vulnerability_alerts`, `github_repository_enable_automated_security_fixes` | Write | Enable repository security features |
| `github_repository_disable_vulnerability_alerts`, `github_repository_disable_automated_security_fixes` | Destructive | Disable repository security features |

REST collection methods use bounded Link-header pagination. Repository rulesets remain in the separate Rulesets domain. Dependabot alert records and broader security configuration are excluded from this baseline namespace and remain tracked by their dedicated follow-up issues.


## Reviews

All 13 operations are registered in the canonical operation registry and are available through `github.reviews` and `github.operations`.

| Operation names | Access | Coverage |
|---|---|---|
| `github_review_list_comments`, `github_review_list_threads`, `github_review_list_thread_comments`, `github_review_list_comment_reactions` | Read | Paginated inline comments, review threads, nested thread comments, and comment reactions |
| `github_review_create_inline_comment`, `github_review_reply_to_comment`, `github_review_update_comment`, `github_review_dismiss`, `github_review_resolve_thread`, `github_review_unresolve_thread`, `github_review_add_comment_reaction` | Write | Inline comment lifecycle, review dismissal, thread resolution, and reaction creation |
| `github_review_delete_comment`, `github_review_delete_comment_reaction` | Destructive | Inline comment and reaction deletion |

REST comment and reaction collections use bounded Link pagination (up to 10 pages and 1,000 items). GraphQL review-thread and nested-comment collections use bounded cursor pagination. Overall review listing/submission and requested-reviewer management remain in `github.pullRequests`; this domain owns dismissal and inline/thread resources. All operations use the configured shared REST/GraphQL clients, propagate AbortSignal, and are exposed to HTTP/MCP through the canonical registry.


## Search

All 6 operations are registered in the canonical operation registry and are available through `github.search` and `github.operations`.

| Operation | Access | API surface |
| --- | --- | --- |
| `github_search_repositories` | Read | Repository search with repository-specific sort fields and qualifiers |
| `github_search_code` | Read | Code search with code-search qualifiers and indexed sorting |
| `github_search_issues` | Read | Issue search with issue qualifiers, advanced search, and lexical/semantic/hybrid modes |
| `github_search_pull_requests` | Read | Pull-request search through the issues search endpoint |
| `github_search_commits` | Read | Commit search with author-date and committer-date sorting |
| `github_search_users` | Read | Public user search with follower, repository-count, and joined-date sorting |

Each method returns one requested page and preserves GitHub's `total_count`, `incomplete_results`, and `items` envelope (including `search_type` when supplied by the API). The query string and its endpoint-specific qualifiers are passed through unchanged, except that issue/PR search adds `is:issue` or `is:pr` when no resource-kind qualifier is present. An explicit `is:issue`, `is:pr`, or `is:pull-request` qualifier is never rewritten.

Search endpoints accept up to 100 results per page and expose at most 1,000 results for one search. The `page` and `per_page` values are forwarded to GitHub; later pages are requested explicitly by the caller. A response with `incomplete_results: true` remains marked incomplete and must not be treated as a complete result set. Issue and pull-request search additionally expose GitHub's `advanced_search` and `search_type` query parameters.

All operations use the configured shared REST client, propagate AbortSignal, and are exposed to HTTP/MCP through the canonical registry.


## Discussions

All 15 operations are registered in the canonical operation registry and are available through `github.discussions` and `github.operations`.

| Operation | Access | API surface |
| --- | --- | --- |
| `github_discussion_list_categories`, `github_discussion_list`, `github_discussion_get`, `github_discussion_list_comments`, `github_discussion_list_reactions` | Read | Category lookup, discussion lookup/listing, comment listing, and reaction listing |
| `github_discussion_create`, `github_discussion_update`, `github_discussion_create_comment`, `github_discussion_reply_to_comment`, `github_discussion_mark_comment_as_answer`, `github_discussion_unmark_comment_as_answer`, `github_discussion_add_reaction`, `github_discussion_update_comment`, `github_discussion_remove_reaction` | Write | Discussion, comment, accepted-answer, and reaction changes |
| `github_discussion_delete_comment` | Destructive | Discussion comment deletion |

Discussions use the configured shared GraphQL client. Discussion, comment, and reaction lists use bounded cursor pagination (up to 10 pages and 1,000 items) and return the items together with page count, truncation/continuation state, next cursor, and any GraphQL errors returned with partial data. This prevents a truncated or partial result from being presented as a complete list.

Discussion and discussion-comment resources have dedicated public types and are not represented as issue comments or pull-request review comments. Replies use GitHub's `addDiscussionComment` mutation with `replyToId`. Accepted-answer operations are supported only in answerable discussion categories; GitHub reports an operation error for categories that do not support answers. Reaction operations accept the node ID of either a discussion or a discussion comment.


## Projects V2

All 23 operations are registered in the canonical operation registry and are available through `github.projects` and `github.operations`.

| Operation | Access | API surface |
| --- | --- | --- |
| `github_project_list`, `github_project_get`, `github_project_list_fields`, `github_project_list_items` | Read | Organization or user projects, fields, and items; collection operations use cursor pagination |
| `github_project_create`, `github_project_copy`, `github_project_update`, `github_project_close`, `github_project_create_field`, `github_project_update_field`, `github_project_add_item`, `github_project_update_item_field`, `github_project_update_item_position`, `github_project_archive_item`, `github_project_unarchive_item`, `github_project_create_draft_issue`, `github_project_link_repository`, `github_project_unlink_repository`, `github_project_mark_as_template`, `github_project_unmark_as_template` | Write | Project lifecycle, custom field configuration and values, item lifecycle/position, draft issues, repository links, and template state |
| `github_project_delete`, `github_project_delete_field`, `github_project_delete_item` | Destructive | Permanent project, field, or project-item deletion |

Classic Projects is retired and is not included. Projects V2 methods use the configured shared GraphQL client. List methods use bounded cursor pagination (up to 10 pages and 1,000 items) and return `items`, `pages`, `hasMore`, `truncated`, `nextCursor`, and partial GraphQL errors. Owner-scoped list/get/create methods support both organizations and users; `ownerType` defaults to `organization`.

Project field schemas cover custom text, number, date, single-select, multi-select, and iteration fields. Item field updates support exactly one of text, number, date, single-select option ID, multi-select option IDs, or iteration ID. GitHub does not allow `updateProjectV2ItemFieldValue` to update issue-owned Assignees, Labels, Milestone, or Repository properties; those remain managed by their owning issue/repository APIs. Template mutations apply only to organization-owned projects. Remaining views, status updates, teams, and collaborators are excluded here and tracked by #6.

## Labels

All 5 operations are registered in the canonical operation registry and are available through `github.labels` and `github.operations`.

| Operation | Access | API surface |
| --- | --- | --- |
| `github_label_list`, `github_label_get` | Read | Paginated repository label listing and lookup by current name |
| `github_label_create`, `github_label_update` | Write | Label creation, rename, and color/description updates |
| `github_label_delete` | Destructive | Repository label deletion |

Label listing follows REST `Link` pagination with a bounded traversal of up to 10 pages and 1,000 labels. The first request defaults to 100 labels per page; callers may set `per_page` (1-100) and `page`. Label names must not be empty or whitespace-only, colors must be six-digit hexadecimal RGB values without a leading `#`, and descriptions are limited to 100 characters. Rename requests keep the current label name in the URL path and send the replacement name as `new_name`. Issue label assignment remains in the Issues domain.
