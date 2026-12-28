# GitHub CLI and API coverage

This document tracks the implementation coverage for the remote GitHub functionality of `gh`. It is intentionally updated incrementally; a command family must not be described as fully implemented until every retained remote operation has an explicit mapping and tests.

**Implementation branch:** `task-1-github-api-mcp`

**Coverage status:** 413 typed operations across 28 namespaces are implemented. The count is broken down by namespace in the PR progress comment and the sections below. This is not a claim of full `gh` CLI parity: the command matrix records exactly which families are built-in, partial, generic-only, or excluded. Generic REST/GraphQL and the HTTP/MCP adapters are available for operations without typed helpers; the exhaustive CLI/OpenAPI/GraphQL and security audit remains in progress.

## Coverage levels

| Status | Meaning |
|---|---|
| Built-in | Typed direct TypeScript operation registered in `github.operations`; unit tests cover request construction/result mapping |
| Generic API | Reachable using `github.rest` or `github.graphql`, but no dedicated typed operation yet |
| Planned | Included in the WP-5/WP-7 inventory; typed method not implemented yet |
| Excluded | Local CLI behavior, credential management, process/browser/editor/shell interaction |

HTTP and MCP coverage is derived from the same registry after WP-8/WP-9. A built-in registry operation will become one operation endpoint and one MCP tool without another implementation.

## Built-in operation inventory

### Repositories

| Operation name | GitHub API | Status |
|---|---|---|
| `github_repository_get` | `GET /repos/{owner}/{repo}` | Built-in |
| `github_repository_list_for_authenticated_user` | `GET /user/repos` | Built-in |
| `github_repository_create` | `POST /user/repos` or `POST /orgs/{org}/repos` | Built-in |
| `github_repository_update` | `PATCH /repos/{owner}/{repo}` | Built-in |
| `github_repository_delete` | `DELETE /repos/{owner}/{repo}` | Built-in |
| `github_repository_fork` | `POST /repos/{owner}/{repo}/forks` | Built-in |
| `github_repository_list_branches` | `GET /repos/{owner}/{repo}/branches` | Built-in |
| `github_repository_get_branch` | `GET /repos/{owner}/{repo}/branches/{branch}` | Built-in |
| `github_repository_create_branch` | `POST /repos/{owner}/{repo}/git/refs` | Built-in |
| `github_repository_compare` | `GET /repos/{owner}/{repo}/compare/{base}...{head}` | Built-in |
| `github_repository_get_content` | `GET /repos/{owner}/{repo}/contents/{path}` | Built-in |
| `github_repository_create_or_update_file` | `PUT /repos/{owner}/{repo}/contents/{path}` | Built-in |
| `github_repository_delete_file` | `DELETE /repos/{owner}/{repo}/contents/{path}` | Built-in |
| `github_repository_get_topics` | `GET /repos/{owner}/{repo}/topics` | Built-in |
| `github_repository_replace_topics` | `PUT /repos/{owner}/{repo}/topics` | Built-in |
| `github_repository_search` | `GET /search/repositories` | Built-in |
| `github_repository_rename` | `PATCH /repos/{owner}/{repo}` (`name`) | Built-in |
| `github_repository_archive` / `github_repository_unarchive` | `PATCH /repos/{owner}/{repo}` (`archived`) | Built-in |
| `github_repository_sync_fork` | `POST /repos/{owner}/{repo}/merge-upstream` | Built-in |
| `github_repository_list_tags` | `GET /repos/{owner}/{repo}/tags` | Built-in |
| `github_repository_list_commits` / `github_repository_get_commit` | `GET /repos/{owner}/{repo}/commits` | Built-in |
| `github_repository_create_ref` / `github_repository_update_ref` / `github_repository_delete_ref` | Git refs endpoints | Built-in |
| `github_repository_list_collaborators` / `github_repository_add_collaborator` / `github_repository_remove_collaborator` | Repository collaborator endpoints | Built-in |
| `github_repository_list_deploy_keys` / `github_repository_add_deploy_key` / `github_repository_delete_deploy_key` | Repository deploy-key endpoints | Built-in |
| `github_repository_list_autolinks` / `github_repository_create_autolink` / `github_repository_delete_autolink` | Repository autolink endpoints | Built-in |

The typed repository inventory now also includes search, rename, archive/unarchive, sync fork, tags, commits, create/update/delete refs, collaborator list/add/remove, deploy-key list/add/delete, and autolink list/create/delete. The typed repository inventory now also includes languages, contributors, branch protection get/replace/delete, vulnerability-alert state/enable/disable, and Dependabot security-fix state/enable/disable. Remaining typed work is repository rulesets, advanced security feature configuration, and broader organization/security administration tracked in WP-7.

### Issues

| Operation name | GitHub API | Status |
|---|---|---|
| `github_issue_get` | `GET /repos/{owner}/{repo}/issues/{issue_number}` | Built-in |
| `github_issue_list` | `GET /repos/{owner}/{repo}/issues` | Built-in |
| `github_issue_create` | `POST /repos/{owner}/{repo}/issues` | Built-in |
| `github_issue_update` | `PATCH /repos/{owner}/{repo}/issues/{issue_number}` | Built-in |
| `github_issue_close` | `PATCH .../issues/{issue_number}` (`state=closed`) | Built-in |
| `github_issue_reopen` | `PATCH .../issues/{issue_number}` (`state=open`) | Built-in |
| `github_issue_delete` | GraphQL `deleteIssue` mutation (node ID fetched first) | Built-in |
| `github_issue_list_comments` | `GET .../issues/{issue_number}/comments` | Built-in |
| `github_issue_create_comment` | `POST .../issues/{issue_number}/comments` | Built-in |
| `github_issue_update_comment` | `PATCH /repos/{owner}/{repo}/issues/comments/{comment_id}` | Built-in |
| `github_issue_delete_comment` | `DELETE /repos/{owner}/{repo}/issues/comments/{comment_id}` | Built-in |
| `github_issue_add_labels` | `POST .../issues/{issue_number}/labels` | Built-in |
| `github_issue_replace_labels` | `PUT .../issues/{issue_number}/labels` | Built-in |
| `github_issue_set_assignees` | `PUT .../issues/{issue_number}/assignees` | Built-in |
| `github_issue_lock` | `PUT .../issues/{issue_number}/lock` | Built-in |
| `github_issue_unlock` | `DELETE .../issues/{issue_number}/lock` | Built-in |
| `github_issue_list_reactions` | `GET .../issues/{issue_number}/reactions` | Built-in |
| `github_issue_add_reaction` | `POST .../issues/{issue_number}/reactions` | Built-in |
| `github_issue_delete_reaction` | `DELETE .../issues/{issue_number}/reactions/{reaction_id}` | Built-in |
| `github_issue_transfer` | `POST .../issues/{issue_number}/transfer` | Built-in |
| `github_issue_pin` / `github_issue_unpin` | GraphQL `pinIssue` / `unpinIssue` | Built-in |
| `github_issue_list_milestones` / `github_issue_get_milestone` / create/update/delete | Repository milestone endpoints | Built-in |
| `github_issue_get_parent` / `github_issue_list_sub_issues` | Issue parent/sub-issue endpoints | Built-in |
| `github_issue_add_sub_issue` / `github_issue_remove_sub_issue` / `github_issue_reprioritize_sub_issue` | Sub-issue relationship endpoints | Built-in |
| `github_issue_list_blocked_by` / `github_issue_list_blocking` | Issue dependency endpoints | Built-in |
| `github_issue_add_blocked_by` / `github_issue_remove_blocked_by` | Issue dependency endpoints | Built-in |
| `github_issue_list_issue_types_for_repository` / `github_issue_list_available_issue_types` | Repository and user issue-type endpoints | Built-in |
| `github_issue_set_issue_type` | GraphQL `updateIssueIssueType` mutation | Built-in |

GitHub's Issues REST resources also return pull request objects in repository issue lists; returned data retains the upstream response rather than pretending all objects are standalone issues.

The typed issue inventory now also includes repository issue search through `github.search.issues`, transfer, pin/unpin, milestone CRUD, parent/sub-issue lookup and management, ordered sub-issue reprioritization, blocked-by/blocking dependency management, repository/user issue-type discovery, and GraphQL issue-type assignment/clearing. No distinct issue-attachment/artifact resource is exposed by the documented GitHub issue API; additional issue metadata gaps remain under review.

### Pull requests

| Operation name | GitHub API | Status |
|---|---|---|
| `github_pull_request_get` | `GET /repos/{owner}/{repo}/pulls/{pull_number}` | Built-in |
| `github_pull_request_list` | `GET /repos/{owner}/{repo}/pulls` | Built-in |
| `github_pull_request_create` | `POST /repos/{owner}/{repo}/pulls` | Built-in |
| `github_pull_request_update` | `PATCH /repos/{owner}/{repo}/pulls/{pull_number}` | Built-in |
| `github_pull_request_close` | `PATCH .../pulls/{pull_number}` (`state=closed`) | Built-in |
| `github_pull_request_reopen` | `PATCH .../pulls/{pull_number}` (`state=open`) | Built-in |
| `github_pull_request_merge` | `PUT .../pulls/{pull_number}/merge` | Built-in |
| `github_pull_request_list_files` | `GET .../pulls/{pull_number}/files` | Built-in |
| `github_pull_request_list_commits` | `GET .../pulls/{pull_number}/commits` | Built-in |
| `github_pull_request_get_diff` | `GET .../pulls/{pull_number}` with diff media type | Built-in |
| `github_pull_request_list_reviews` | `GET .../pulls/{pull_number}/reviews` | Built-in |
| `github_pull_request_create_review` | `POST .../pulls/{pull_number}/reviews` | Built-in |
| `github_pull_request_request_reviewers` | `POST .../pulls/{pull_number}/requested_reviewers` | Built-in |
| `github_pull_request_remove_reviewers` | `DELETE .../pulls/{pull_number}/requested_reviewers` | Built-in |
| `github_pull_request_mark_ready` | GraphQL `markPullRequestReadyForReview` mutation | Built-in |
| `github_pull_request_convert_to_draft` | GraphQL `convertPullRequestToDraft` mutation | Built-in |
| `github_pull_request_update_branch` | `POST .../pulls/{pull_number}/update-branch` | Built-in |
| `github_pull_request_revert` | GraphQL `revertPullRequest` mutation | Built-in |
| `github_pull_request_enable_auto_merge` / `github_pull_request_disable_auto_merge` | GraphQL auto-merge mutations | Built-in |
| `github_pull_request_list_check_runs` | `GET /repos/{owner}/{repo}/commits/{head_sha}/check-runs` | Built-in |
| `github_pull_request_get_commit_status` | `GET /repos/{owner}/{repo}/commits/{head_sha}/status` | Built-in |

The typed pull-request inventory now also includes search through `github.search.pullRequests`, revert of merged pull requests, enable/disable auto-merge, listing check runs on the current head SHA, and combined commit status. Remaining typed work is the GraphQL status-check rollup/merge-state summary, check-suite detail, and additional merge metadata.

### Reviews and inline comments

| Operation name | GitHub API | Status |
|---|---|---|
| `github_review_list_comments` | `GET .../pulls/{pull_number}/comments` | Built-in |
| `github_review_create_inline_comment` | `POST .../pulls/{pull_number}/comments` | Built-in |
| `github_review_reply_to_comment` | `POST .../pulls/{pull_number}/comments/{comment_id}/replies` | Built-in |
| `github_review_update_comment` | `PATCH /repos/{owner}/{repo}/pulls/comments/{comment_id}` | Built-in |
| `github_review_delete_comment` | `DELETE /repos/{owner}/{repo}/pulls/comments/{comment_id}` | Built-in |
| `github_review_dismiss` | GraphQL `dismissPullRequestReview` mutation | Built-in |
| `github_review_list_threads` | GraphQL `PullRequest.reviewThreads` connection | Built-in |
| `github_review_resolve_thread` | GraphQL `resolveReviewThread` mutation | Built-in |
| `github_review_unresolve_thread` | GraphQL `unresolveReviewThread` mutation | Built-in |
| `github_review_list_comment_reactions` / `github_review_add_comment_reaction` / `github_review_delete_comment_reaction` | Inline review comment reaction endpoints | Built-in |
| `github_review_list_thread_comments` | GraphQL `PullRequestReviewThread.comments` cursor connection | Built-in |

The typed review inventory now also includes list/add/delete reactions on inline review comments and bounded GraphQL cursor pagination over all comments nested in a review thread. Remaining work is limited to further review lifecycle and metadata gaps identified by coverage audit.

## Generic API coverage

All GitHub REST methods and relative paths can be called through `github.rest.request` or `github.rest.requestRaw`. Generic GraphQL query/mutation execution is available through `github.graphql.request`. The client is scoped to the consumer-configured host, prevents arbitrary absolute URLs and protected header overrides, and supports pagination helpers. Generic REST/GraphQL access is the fallback for every not-yet-built typed operation.

## Remote CLI families still to cover

| `gh` command family | Current coverage |
|---|---|
| `gh api` | Generic REST/GraphQL client and HTTP/MCP adapter routes are implemented. The generic API is the fallback for endpoints without typed helpers. |
| `gh repo` | **Partial:** 46 typed repository operations plus 5 ruleset operations. Covers CRUD, fork, branch/ref/tag/commit/compare, contents, topics, collaborators, deploy keys, autolinks, languages/contributors, branch protection, vulnerability-alert state, and Dependabot security-fix state. Advanced security alert/configuration APIs and exhaustive subcommand parity remain. |
| `gh issue` | **Partial:** 39 typed issue operations. Covers lifecycle, comments, labels/assignees, lock, reactions, transfer, pinning, milestones, sub-issues, dependencies, and issue types. Remaining remote issue metadata/subcommand coverage is part of WP-10; no separate issue attachment resource is documented. |
| `gh pr` | **Core typed coverage:** 25 operations for lifecycle/merge, files/diff/commits, reviews/reviewers, draft/ready, branch update, revert, auto-merge, check runs/suites, merge metadata, and status rollup. Exhaustive CLI flag/remote-action parity is still part of WP-10. |
| `gh discussion` | **Built-in:** 15 typed operations for categories, list/get/create/update discussions, comments/replies, accepted answers, and reactions. |
| `gh gist` | **Built-in:** 20 typed operations for gist CRUD, comments, public/user/starred lists, forks, revisions/history, and star state. Local `gist clone` is excluded as a local Git operation. |
| `gh project` | **Partial:** 22 typed Projects V2 GraphQL operations for projects, fields, items, draft issues, repository links, copy, and templates. Views/status updates and team/collaborator administration remain; Projects (classic) REST is retired and excluded. |
| `gh release` | **Built-in:** 11 typed operations for release CRUD/latest/by-tag and asset list/upload/download/delete. Release asset/signature verification and trust policy are not implemented. |
| `gh run` / `gh workflow` | **Built-in common remote surface:** 28 Actions operations for workflow list/get/dispatch/enable/disable; run list/get/watch/cancel/force-cancel/rerun/delete/approve; jobs and attempts; pending deployment approval; artifact and run/job/attempt log downloads. Exhaustive option/permission parity remains part of WP-10. |
| `gh search` | **Built-in:** 6 typed search operations for repositories, code, issues, pull requests, commits, and users. |
| `gh org` | **Partial:** 17 typed operations for organization lookup/listing, members, teams, team membership/repositories, organization repositories, invitations, and membership lifecycle. Enterprise administration and broader org security settings remain. |
| `gh status` | **Partial:** 10 notification operations for inbox/repository notifications, thread state, and subscriptions. The composite CLI status summary (review requests and assigned issue/PR aggregation) is not fully represented by a dedicated typed operation. |
| `gh secret` / `gh variable` | **Built-in:** 9 secret operations and 4 variable operations across repository, organization, and environment scopes; organization secret selected-repository access is covered. Secret synchronization workflows remain. |
| `gh ssh-key` / `gh gpg-key` | **Built-in:** 6 total operations (list/add/delete for each key type). Local key generation/file management is excluded; further account key metadata/verification depends on API availability. |
| `gh label` / `gh milestone` | **Built-in:** 5 typed operations for each resource (list/get/create/update/delete). |
| `gh ruleset` | **Built-in:** 5 repository/organization ruleset operations (list/get/create/update/delete). Advanced strongly typed rule/condition builders are not yet provided; generic payloads retain the documented schema. |
| `gh codespace` | **Built-in remote surface:** 25 operations for list/create/get/update/delete/start/stop, machine types, devcontainer metadata/permissions, export/publish, organization access policies, and organization member lifecycle. Creation logs use the CLI's SSH path; forwarded-port visibility/forwarding is not exposed as a documented public REST endpoint, and local tunnels/editor are excluded. |
| `gh attestation` | **Partial:** 14 operations for repository bundle create/list, organization/user list and bulk-list/delete, organization repository listing, and credential-safe signed bundle download. Signature/certificate/identity verification, Rekor trust evaluation, and TUF trusted-root retrieval/verification remain. |
| `gh agent-task` / `gh copilot` | **Not typed:** no dedicated operations yet. Public API availability, authentication permissions, and preview/host constraints must be established before implementation; generic REST/GraphQL remains available for documented API endpoints. |
| Other GitHub domains | **Built-in:** Webhooks 23; Deployments/statuses 7; Environments/branch policies 9; Checks 12 (write operations require GitHub App authentication); Commit statuses 3; Packages metadata/version lifecycle 27. Registry artifact push/pull protocols remain consumer-owned. |

## Excluded CLI behavior

Credential storage and authentication flows, shell/browser/editor interaction, local Git operations, local files/processes, and daemon lifecycle remain consumer responsibilities or explicit non-goals. See the [full plan](../README.md#7-remote-github-cli-command-coverage-inventory) for the exclusion rules.

## Verification notes

- Operation registry names are the source of truth for direct API, HTTP operation catalog, and MCP tool registration.
- The current WP-5 inventory contains 123 registered direct operations: 46 repositories, 39 issues, 25 pull requests, and 13 reviews/comments.
- Tests verify the domain request method/path/body and decoded output against mocked fetch responses.
- No tests require a real PAT or a live GitHub account.
- Update this matrix as operations are added; do not mark a family complete based solely on generic API fallback.


### Search

| Operation name | GitHub API | Status |
|---|---|---|
| `github_search_repositories` | `GET /search/repositories` | Built-in |
| `github_search_code` | `GET /search/code` | Built-in |
| `github_search_issues` | `GET /search/issues` | Built-in |
| `github_search_pull_requests` | `GET /search/issues` with `is:pr` qualifier | Built-in |
| `github_search_commits` | `GET /search/commits` | Built-in |
| `github_search_users` | `GET /search/users` | Built-in |

### GitHub Actions

| Operation name | GitHub API | Status |
|---|---|---|
| `github_actions_list_workflows` | `GET /repos/{owner}/{repo}/actions/workflows` | Built-in |
| `github_actions_get_workflow` | `GET .../actions/workflows/{workflow_id}` | Built-in |
| `github_actions_dispatch_workflow` | `POST .../actions/workflows/{workflow_id}/dispatches` | Built-in |
| `github_actions_enable_workflow` | `PUT .../actions/workflows/{workflow_id}/enable` | Built-in |
| `github_actions_disable_workflow` | `PUT .../actions/workflows/{workflow_id}/disable` | Built-in |
| `github_actions_list_runs` | `GET .../actions/runs` or `.../workflows/{id}/runs` | Built-in |
| `github_actions_get_run` | `GET .../actions/runs/{run_id}` | Built-in |
| `github_actions_cancel_run` | `POST .../actions/runs/{run_id}/cancel` | Built-in |
| `github_actions_rerun` | `POST .../actions/runs/{run_id}/rerun` | Built-in |
| `github_actions_rerun_failed_jobs` | `POST .../actions/runs/{run_id}/rerun-failed-jobs` | Built-in |
| `github_actions_list_jobs` | `GET .../actions/runs/{run_id}/jobs` | Built-in |
| `github_actions_get_job` | `GET .../actions/jobs/{job_id}` | Built-in |
| `github_actions_list_artifacts` | `GET .../actions/artifacts` or `.../actions/runs/{run_id}/artifacts` | Built-in |
| `github_actions_download_artifact` | `GET .../actions/artifacts/{artifact_id}/zip` with safe redirect handling | Built-in |
| `github_actions_download_run_logs` | `GET .../actions/runs/{run_id}/logs` with safe redirect handling | Built-in |
| `github_actions_rerun_job` | `POST .../actions/jobs/{job_id}/rerun` | Built-in |
| `github_actions_force_cancel_run` | `POST .../actions/runs/{run_id}/force-cancel` | Built-in; destructive |
| `github_actions_delete_run` | `DELETE .../actions/runs/{run_id}` | Built-in; destructive |
| `github_actions_delete_run_logs` | `DELETE .../actions/runs/{run_id}/logs` | Built-in; destructive |
| `github_actions_approve_run` | `POST .../actions/runs/{run_id}/approve` | Built-in |
| `github_actions_list_run_approvals` | `GET .../actions/runs/{run_id}/approvals` | Built-in |
| `github_actions_get_pending_deployments` | `GET .../actions/runs/{run_id}/pending_deployments` | Built-in |
| `github_actions_review_pending_deployments` | `POST .../actions/runs/{run_id}/pending_deployments` | Built-in |
| `github_actions_get_run_attempt` | `GET .../actions/runs/{run_id}/attempts/{attempt_number}` | Built-in |
| `github_actions_list_jobs_for_run_attempt` | `GET .../actions/runs/{run_id}/attempts/{attempt_number}/jobs` | Built-in |
| `github_actions_download_run_attempt_logs` | `GET .../actions/runs/{run_id}/attempts/{attempt_number}/logs` with safe redirect handling | Built-in |
| `github_actions_download_job_logs` | `GET .../actions/jobs/{job_id}/logs` with safe redirect handling | Built-in |

Actions now exposes 28 typed operations, including bounded watch/poll, attempt-specific metadata and jobs, credential-safe downloads, run/job reruns (with optional debug logging), run deletion, force cancellation, fork-run approval, and environment deployment approval. Rerunning one job also accepts the debugger flag. Generic REST remains available for documented Actions endpoints not yet typed.


### Gists

| Operation name | GitHub API | Status |
|---|---|---|
| `github_gist_list` | `GET /gists` | Built-in |
| `github_gist_get` | `GET /gists/{gist_id}` | Built-in |
| `github_gist_create` | `POST /gists` | Built-in |
| `github_gist_update` | `PATCH /gists/{gist_id}` | Built-in |
| `github_gist_delete` | `DELETE /gists/{gist_id}` | Built-in |
| `github_gist_list_comments` | `GET /gists/{gist_id}/comments` | Built-in |
| `github_gist_get_comment` | `GET /gists/{gist_id}/comments/{comment_id}` | Built-in |
| `github_gist_create_comment` | `POST /gists/{gist_id}/comments` | Built-in |
| `github_gist_update_comment` | `PATCH /gists/{gist_id}/comments/{comment_id}` | Built-in |
| `github_gist_delete_comment` | `DELETE /gists/{gist_id}/comments/{comment_id}` | Built-in |
| `github_gist_list_public` | `GET /gists/public` | Built-in |
| `github_gist_list_starred` | `GET /gists/starred` | Built-in |
| `github_gist_list_for_user` | `GET /users/{username}/gists` | Built-in |
| `github_gist_list_forks` / `github_gist_fork` | `GET/POST /gists/{gist_id}/forks` | Built-in |
| `github_gist_list_commits` | `GET /gists/{gist_id}/commits` | Built-in |
| `github_gist_get_revision` | `GET /gists/{gist_id}/{sha}` | Built-in |
| `github_gist_is_starred` / `github_gist_star` / `github_gist_unstar` | `GET/PUT/DELETE /gists/{gist_id}/star` | Built-in |

Gist file rename is supported through `github.gists.update`: set the old filename to a null content value and add the new filename with its replacement content. All remote Gist REST resource families used by the direct client are now covered. Local clone remains excluded because it is a local Git operation.

### Releases

| Operation name | GitHub API | Status |
|---|---|---|
| `github_release_list` | `GET /repos/{owner}/{repo}/releases` | Built-in |
| `github_release_get` | `GET .../releases/{release_id}` | Built-in |
| `github_release_get_by_tag` | `GET .../releases/tags/{tag_name}` | Built-in |
| `github_release_get_latest` | `GET .../releases/latest` | Built-in |
| `github_release_create` | `POST .../releases` | Built-in |
| `github_release_update` | `PATCH .../releases/{release_id}` | Built-in |
| `github_release_delete` | `DELETE .../releases/{release_id}` | Built-in |
| `github_release_list_assets` | `GET .../releases/{release_id}/assets` | Built-in |
| `github_release_delete_asset` | `DELETE .../releases/assets/{asset_id}` | Built-in |
| `github_release_download_asset` | `GET .../releases/assets/{asset_id}` with safe redirect handling | Built-in |
| `github_release_upload_asset` | `POST .../releases/{release_id}/assets?name={name}&label={label}` to the configured upload endpoint | Built-in |

Remaining Release work: verify/attestation flows. Asset uploads use a separately configured upload endpoint (GitHub.com defaults to `uploads.github.com`; GHES defaults to its REST endpoint).


### Discussions

| Operation name | GitHub API | Status |
|---|---|---|
| `github_discussion_list_categories` | GraphQL `Repository.discussionCategories` | Built-in |
| `github_discussion_list` | GraphQL `Repository.discussions` connection | Built-in |
| `github_discussion_get` | GraphQL `Repository.discussion(number)` | Built-in |
| `github_discussion_create` | GraphQL `createDiscussion` mutation | Built-in |
| `github_discussion_update` | GraphQL `updateDiscussion` mutation | Built-in |
| `github_discussion_list_comments` | GraphQL `Discussion.comments` connection | Built-in |
| `github_discussion_create_comment` | GraphQL `addDiscussionComment` mutation | Built-in |
| `github_discussion_reply_to_comment` | GraphQL `addDiscussionCommentReply` mutation | Built-in |
| `github_discussion_mark_comment_as_answer` | GraphQL `markDiscussionCommentAsAnswer` mutation | Built-in |
| `github_discussion_unmark_comment_as_answer` | GraphQL `unmarkDiscussionCommentAsAnswer` mutation | Built-in |
| `github_discussion_add_reaction` | GraphQL `addReaction` mutation | Built-in |
| `github_discussion_update_comment` | GraphQL `updateDiscussionComment` mutation | Built-in |
| `github_discussion_delete_comment` | GraphQL `deleteDiscussionComment` mutation | Built-in |
| `github_discussion_list_reactions` | GraphQL `Reactable.reactions` cursor connection | Built-in |
| `github_discussion_remove_reaction` | GraphQL `removeReaction` mutation | Built-in |

Discussion comment editing/deletion and reaction listing/removal are now implemented and covered by deterministic tests.


### Projects V2

| Operation name | GitHub API | Status |
|---|---|---|
| `github_project_list` | GraphQL `Organization.projectsV2` connection | Built-in |
| `github_project_get` | GraphQL `Organization.projectV2(number)` | Built-in |
| `github_project_create` | GraphQL `createProjectV2` mutation | Built-in |
| `github_project_update` | GraphQL `updateProjectV2` mutation | Built-in |
| `github_project_delete` | GraphQL `deleteProjectV2` mutation | Built-in |
| `github_project_list_fields` | GraphQL `ProjectV2.fields` connection | Built-in |
| `github_project_list_items` | GraphQL `ProjectV2.items` connection | Built-in |
| `github_project_add_item` | GraphQL `addProjectV2ItemById` mutation | Built-in |
| `github_project_delete_item` | GraphQL `deleteProjectV2Item` mutation | Built-in |
| `github_project_archive_item` | GraphQL `archiveProjectV2Item` mutation | Built-in |
| `github_project_update_item_field` | GraphQL `updateProjectV2ItemFieldValue` mutation | Built-in |
| `github_project_create_draft_issue` | GraphQL `addProjectV2DraftIssue` mutation | Built-in |
| `github_project_unarchive_item` | GraphQL `unarchiveProjectV2Item` mutation | Built-in |
| `github_project_update_item_position` | GraphQL `updateProjectV2ItemPosition` mutation | Built-in |
| `github_project_create_field` / `github_project_update_field` / `github_project_delete_field` | GraphQL custom field lifecycle mutations | Built-in |
| `github_project_link_repository` / `github_project_unlink_repository` | GraphQL repository link/unlink mutations | Built-in |
| `github_project_copy` | GraphQL `copyProjectV2` mutation | Built-in |
| `github_project_mark_as_template` / `github_project_unmark_as_template` | GraphQL project template mutations | Built-in |

Remaining Project V2 work: project views/status updates, team linking/collaborator administration, and additional project workflow metadata. Projects (classic) REST API was sunset on April 1, 2025 and is excluded.


## Adapter coverage status

### HTTP

The initial consumer-mounted Node `RequestListener` is implemented in `src/http/github-http-handler.ts`:

- health and operation discovery;
- operation schema lookup and execution;
- generic REST and GraphQL endpoints;
- request body limit, input/error mapping, caller-header allowlist;
- response header allowlist and streamed upstream/binary responses.

HTTP route tests are in `src/http/github-http-handler.test.ts`. Status: implementation and tests are present; CI run [#52146269933](https://github.com/aliaksandrZh/azh-gh/actions/runs/52146269933) passed. Broader route/error/cancellation test coverage and the security audit remain.

### MCP

The transport-independent MCP tool catalog/dispatcher is implemented in `src/mcp/github-mcp-tools.ts`:

- all operation-registry entries become tools with the same stable names and input schemas;
- generic REST and GraphQL tools are included;
- read/write/destructive intent annotations are included;
- binary downloads are represented as embedded resources;
- JSON/text/binary output is bounded and streamed to a size-limited buffer;
- `registerGitHubMcpTools` exposes a small registrar interface for consumer-owned MCP servers.

MCP tool tests are in `src/mcp/github-mcp-tools.test.ts`. Status: implementation and tests are present; CI run [#52146269933](https://github.com/aliaksandrZh/azh-gh/actions/runs/52146269933) passed. Consumer SDK integration and security audit remain.


### Users

| Operation name | GitHub API | Status |
|---|---|---|
| `github_user_get_current` | `GET /user` | Built-in |
| `github_user_get` | `GET /users/{username}` | Built-in |
| `github_user_list_emails` | `GET /user/emails` with bounded pagination | Built-in |
| `github_user_list_public_emails` | `GET /user/public_emails` with bounded pagination | Built-in |
| `github_user_add_emails` | `POST /user/emails` | Built-in |
| `github_user_delete_emails` | `DELETE /user/emails` | Built-in |
| `github_user_set_email_visibility` | `PATCH /user/email/visibility` | Built-in |

Email endpoints require the corresponding GitHub user/email permissions or classic PAT scopes. The package does not infer or expand token permissions; GitHub's authorization errors are surfaced through the shared REST error mapping.

### Organizations and teams

| Operation name | GitHub API | Status |
|---|---|---|
| `github_organization_list` | `GET /user/orgs` | Built-in |
| `github_organization_get` | `GET /orgs/{org}` | Built-in |
| `github_organization_list_members` | `GET /orgs/{org}/members` | Built-in |
| `github_organization_list_teams` | `GET /orgs/{org}/teams` | Built-in |
| `github_organization_get_team` | `GET /orgs/{org}/teams/{team_slug}` | Built-in |
| `github_organization_list_team_members` | `GET /orgs/{org}/teams/{team_slug}/members` | Built-in |
| `github_organization_list_team_repositories` | `GET /orgs/{org}/teams/{team_slug}/repos` | Built-in |
| `github_organization_get_team_membership` | `GET /orgs/{org}/teams/{team_slug}/memberships/{username}` | Built-in |
| `github_organization_add_team_member` | `PUT /orgs/{org}/teams/{team_slug}/memberships/{username}` | Built-in |
| `github_organization_remove_team_member` | `DELETE /orgs/{org}/teams/{team_slug}/memberships/{username}` | Built-in |
| `github_organization_list_repositories` | `GET /orgs/{org}/repos` | Built-in |
| `github_organization_list_invitations` | `GET /orgs/{org}/invitations` | Built-in |
| `github_organization_create_invitation` | `POST /orgs/{org}/invitations` | Built-in |
| `github_organization_cancel_invitation` | `DELETE /orgs/{org}/invitations/{invitation_id}` | Built-in |
| `github_organization_get_membership` | `GET /orgs/{org}/memberships/{username}` | Built-in |
| `github_organization_set_membership` | `PUT /orgs/{org}/memberships/{username}` | Built-in |
| `github_organization_remove_membership` | `DELETE /orgs/{org}/memberships/{username}` | Built-in |
| `github_organization_list_repositories` | `GET /orgs/{org}/repos` | Built-in |
| `github_organization_list_invitations` | `GET /orgs/{org}/invitations` | Built-in |
| `github_organization_create_invitation` | `POST /orgs/{org}/invitations` | Built-in |
| `github_organization_cancel_invitation` | `DELETE /orgs/{org}/invitations/{invitation_id}` | Built-in |
| `github_organization_get_membership` | `GET /orgs/{org}/memberships/{username}` | Built-in |
| `github_organization_set_membership` | `PUT /orgs/{org}/memberships/{username}` | Built-in |
| `github_organization_remove_membership` | `DELETE /orgs/{org}/memberships/{username}` | Built-in |

Remaining organization work: permissioned public/private email resources, enterprise administration, and additional repository settings.


### SSH keys

| Operation name | GitHub API | Status |
|---|---|---|
| `github_ssh_key_list` | `GET /user/keys` | Built-in |
| `github_ssh_key_add` | `POST /user/keys` | Built-in |
| `github_ssh_key_delete` | `DELETE /user/keys/{key_id}` | Built-in |

### GPG keys

| Operation name | GitHub API | Status |
|---|---|---|
| `github_gpg_key_list` | `GET /user/gpg_keys` | Built-in |
| `github_gpg_key_add` | `POST /user/gpg_keys` | Built-in |
| `github_gpg_key_delete` | `DELETE /user/gpg_keys/{key_id}` | Built-in |

Key generation and local key-file management are excluded; the consumer supplies public-key content for add operations.


### Actions variables

| Operation name | GitHub API | Status |
|---|---|---|
| `github_variable_list` | `GET /repos/{owner}/{repo}/actions/variables`, `/orgs/{org}/actions/variables`, or environment variables collection | Built-in |
| `github_variable_get` | `GET {variables_collection}/{name}` | Built-in |
| `github_variable_set` | `GET {variables_collection}/{name}`, then `POST` or `PATCH` | Built-in |
| `github_variable_delete` | `DELETE {variables_collection}/{name}` | Built-in |

The variable namespace validates scope-specific target fields and supports repository, organization, and environment scopes. Actions secrets use the consumer-provided LibSodium sealed-box provider; repository, organization, and environment scopes plus selected-repository access are implemented and covered by tests.


### Actions secrets

| Operation name | GitHub API | Status |
|---|---|---|
| `github_secret_list` | `GET {scope}/actions/secrets` | Built-in |
| `github_secret_get` | `GET {scope}/actions/secrets/{secret_name}` | Built-in |
| `github_secret_get_public_key` | `GET {scope}/actions/secrets/public-key` | Built-in |
| `github_secret_set` | Public-key retrieval, caller-provided sealed-box encryption, then `PUT {scope}/actions/secrets/{secret_name}` | Built-in |
| `github_secret_delete` | `DELETE {scope}/actions/secrets/{secret_name}` | Built-in |
| `github_secret_list_selected_repositories` | `GET /orgs/{org}/actions/secrets/{secret_name}/repositories` | Built-in |
| `github_secret_set_selected_repositories` | `PUT /orgs/{org}/actions/secrets/{secret_name}/repositories` | Built-in |
| `github_secret_add_selected_repository` | `PUT /orgs/{org}/actions/secrets/{secret_name}/repositories/{repository_id}` | Built-in |
| `github_secret_remove_selected_repository` | `DELETE /orgs/{org}/actions/secrets/{secret_name}/repositories/{repository_id}` | Built-in |

The scope selector supports repository, organization, and environment secrets. Organization secrets require a visibility setting; selected visibility also accepts a repository ID allowlist and supports listing, replacing, adding, and removing repository access. Secret plaintext is encrypted with the consumer-injected `secretEncryptionProvider`; operation responses contain metadata only.

### Repository labels

| Operation name | GitHub API | Status |
|---|---|---|
| `github_label_list` | `GET /repos/{owner}/{repo}/labels` | Built-in |
| `github_label_get` | `GET /repos/{owner}/{repo}/labels/{name}` | Built-in |
| `github_label_create` | `POST /repos/{owner}/{repo}/labels` | Built-in |
| `github_label_update` | `PATCH /repos/{owner}/{repo}/labels/{name}` | Built-in |
| `github_label_delete` | `DELETE /repos/{owner}/{repo}/labels/{name}` | Built-in |

### Milestones

| Operation name | GitHub API | Status |
|---|---|---|
| `github_milestone_list` | `GET /repos/{owner}/{repo}/milestones` | Built-in |
| `github_milestone_get` | `GET /repos/{owner}/{repo}/milestones/{number}` | Built-in |
| `github_milestone_create` | `POST /repos/{owner}/{repo}/milestones` | Built-in |
| `github_milestone_update` | `PATCH /repos/{owner}/{repo}/milestones/{number}` | Built-in |
| `github_milestone_delete` | `DELETE /repos/{owner}/{repo}/milestones/{number}` | Built-in |


### Rulesets

| Operation name | GitHub API | Status |
|---|---|---|
| `github_ruleset_list` | `GET /repos/{owner}/{repo}/rulesets` or `GET /orgs/{org}/rulesets` | Built-in |
| `github_ruleset_get` | `GET .../rulesets/{ruleset_id}` | Built-in |
| `github_ruleset_create` | `POST .../rulesets` | Built-in |
| `github_ruleset_update` | `PUT .../rulesets/{ruleset_id}` | Built-in |
| `github_ruleset_delete` | `DELETE .../rulesets/{ruleset_id}` | Built-in |

The `github.rulesets` namespace selects repository or organization scope explicitly. Repository listing/get supports `includes_parents`; the full GitHub ruleset payload is passed through in a typed object so newly supported conditions/rules are not blocked by a reduced local model. Delete is classified as destructive.


### Actions Secrets

| Operation name | GitHub API | Status |
|---|---|---|
| `github_secret_list` | `GET .../actions/secrets` at repository, organization, or environment scope | Built-in |
| `github_secret_get` | `GET .../actions/secrets/{secret_name}` (metadata only) | Built-in |
| `github_secret_get_public_key` | `GET .../actions/secrets/public-key` | Built-in |
| `github_secret_set` | `PUT .../actions/secrets/{secret_name}` with `encrypted_value` and `key_id` | Built-in |
| `github_secret_delete` | `DELETE .../actions/secrets/{secret_name}` | Built-in |

The `github.secrets` namespace supports repository, organization, and environment targets. `set` requires a caller-supplied `GitHubSecretEncryptionProvider` that implements GitHub's LibSodium sealed-box algorithm. The package retrieves the public key and sends only Base64 ciphertext and key ID in the write request; it does not implement crypto primitives, persist secrets, or return plaintext. Organization writes also require explicit visibility; selected visibility requires repository IDs. Organization-wide selected-repository assignment management remains a separate operation gap.


### Notifications

| Operation name | GitHub API | Status |
|---|---|---|
| `github_notification_list` | `GET /notifications` | Built-in |
| `github_notification_list_repository` | `GET /repos/{owner}/{repo}/notifications` | Built-in |
| `github_notification_get_thread` | `GET /notifications/threads/{thread_id}` | Built-in |
| `github_notification_mark_all_as_read` | `PUT /notifications` | Built-in |
| `github_notification_mark_thread_as_read` | `PATCH /notifications/threads/{thread_id}` | Built-in |
| `github_notification_mark_thread_as_done` | `DELETE /notifications/threads/{thread_id}` | Built-in |
| `github_notification_get_thread_subscription` | `GET /notifications/threads/{thread_id}/subscription` | Built-in |
| `github_notification_set_thread_subscription` | `PUT /notifications/threads/{thread_id}/subscription` | Built-in |
| `github_notification_delete_thread_subscription` | `DELETE /notifications/threads/{thread_id}/subscription` | Built-in |
| `github_notification_mark_repository_as_read` | `PUT /repos/{owner}/{repo}/notifications` | Built-in |

The notification namespace supports user and repository inbox listing, thread retrieval/read/done state, marking all or repository notifications as read, and thread subscription management. Listing filters include `all`, `is_done`, `participating`, `since`, `before`, and REST pagination. See GitHub's notification endpoint permissions: some write endpoints are not available to fine-grained personal access tokens.
 
### Codespaces

| Operation name | GitHub API | Status |
|---|---|---|
| `github_codespace_list` | `GET /user/codespaces` | Built-in |
| `github_codespace_list_repository` | `GET /repos/{owner}/{repo}/codespaces` | Built-in |
| `github_codespace_create` | `POST /user/codespaces` | Built-in |
| `github_codespace_create_repository` | `POST /repos/{owner}/{repo}/codespaces` | Built-in |
| `github_codespace_create_from_pull_request` | `POST /repos/{owner}/{repo}/pulls/{pull_number}/codespaces` | Built-in |
| `github_codespace_get` | `GET /user/codespaces/{codespace_name}` | Built-in |
| `github_codespace_update` | `PATCH /user/codespaces/{codespace_name}` | Built-in |
| `github_codespace_delete` | `DELETE /user/codespaces/{codespace_name}` | Built-in |
| `github_codespace_start` | `POST /user/codespaces/{codespace_name}/start` | Built-in |
| `github_codespace_stop` | `POST /user/codespaces/{codespace_name}/stop` | Built-in |
| `github_codespace_list_repository_machines` | `GET /repos/{owner}/{repo}/codespaces/machines` | Built-in |
| `github_codespace_list_machines` | `GET /user/codespaces/{codespace_name}/machines` | Built-in |
| `github_codespace_list_devcontainer_configs` | `GET /repos/{owner}/{repo}/codespaces/devcontainers` | Built-in |
| `github_codespace_get_default_attributes` | `GET /repos/{owner}/{repo}/codespaces/new` | Built-in |
| `github_codespace_check_devcontainer_permissions` | `GET /repos/{owner}/{repo}/codespaces/permissions_check` | Built-in |
| `github_codespace_export` | `POST /user/codespaces/{codespace_name}/exports` | Built-in |
| `github_codespace_get_export` | `GET /user/codespaces/{codespace_name}/exports/{export_id}` | Built-in |
| `github_codespace_publish` | `POST /user/codespaces/{codespace_name}/publish` | Built-in |
| `github_codespace_list_organization` | `GET /orgs/{org}/codespaces` | Built-in |
| `github_codespace_list_organization_member` | `GET /orgs/{org}/members/{username}/codespaces` | Built-in |
| `github_codespace_set_organization_access` | `PUT /orgs/{org}/codespaces/access` | Built-in |
| `github_codespace_add_organization_access_users` | `POST /orgs/{org}/codespaces/access/selected_users` | Built-in |
| `github_codespace_remove_organization_access_users` | `DELETE /orgs/{org}/codespaces/access/selected_users` | Built-in |
| `github_codespace_stop_organization_member` | `POST /orgs/{org}/members/{username}/codespaces/{codespace_name}/stop` | Built-in |
| `github_codespace_delete_organization_member` | `DELETE /orgs/{org}/members/{username}/codespaces/{codespace_name}` | Built-in |

The 18 typed operations cover remote REST lifecycle and repository/devcontainer metadata. SSH session attachment, editor launch, and local port forwarding are client-side behavior and excluded. Codespace logs and port visibility/forwarding configuration are still planned and must not be inferred from these endpoints.


### Actions Secrets

| Operation name | GitHub API | Status |
|---|---|---|
| `github_secret_list` | `GET .../actions/secrets` at repository, organization, or environment scope | Built-in |
| `github_secret_get` | `GET .../actions/secrets/{secret_name}` (metadata only) | Built-in |
| `github_secret_get_public_key` | `GET .../actions/secrets/public-key` | Built-in |
| `github_secret_set` | `PUT .../actions/secrets/{secret_name}` with `encrypted_value` and `key_id` | Built-in |
| `github_secret_delete` | `DELETE .../actions/secrets/{secret_name}` | Built-in |
| `github_secret_list_selected_repositories` | `GET /orgs/{org}/actions/secrets/{secret_name}/repositories` | Built-in |
| `github_secret_set_selected_repositories` | `PUT /orgs/{org}/actions/secrets/{secret_name}/repositories` | Built-in |
| `github_secret_add_selected_repository` | `PUT /orgs/{org}/actions/secrets/{secret_name}/repositories/{repository_id}` | Built-in |
| `github_secret_remove_selected_repository` | `DELETE /orgs/{org}/actions/secrets/{secret_name}/repositories/{repository_id}` | Built-in |

The `github.secrets` namespace supports repository, organization, and environment targets. `set` requires a caller-supplied `GitHubSecretEncryptionProvider` implementing GitHub's LibSodium sealed-box algorithm. The package retrieves the public key and sends only Base64 ciphertext and key ID in the write request; it does not implement crypto primitives, persist secrets, or return plaintext. Organization writes require explicit visibility; selected visibility requires repository IDs. Organization secret allowlist operations are separately exposed.

### Codespaces

| Operation name | GitHub API | Status |
|---|---|---|
| `github_codespace_list` | `GET /user/codespaces` | Built-in |
| `github_codespace_list_repository` | `GET /repos/{owner}/{repo}/codespaces` | Built-in |
| `github_codespace_create` | `POST /user/codespaces` | Built-in |
| `github_codespace_create_repository` | `POST /repos/{owner}/{repo}/codespaces` | Built-in |
| `github_codespace_create_from_pull_request` | `POST /repos/{owner}/{repo}/pulls/{pull_number}/codespaces` | Built-in |
| `github_codespace_get` / update / delete | `GET/PATCH/DELETE /user/codespaces/{codespace_name}` | Built-in |
| `github_codespace_start` / `github_codespace_stop` | `POST .../{codespace_name}/start|stop` | Built-in |
| `github_codespace_list_repository_machines` | `GET /repos/{owner}/{repo}/codespaces/machines` | Built-in |
| `github_codespace_list_machines` | `GET /user/codespaces/{codespace_name}/machines` | Built-in |
| `github_codespace_list_devcontainer_configs` | `GET /repos/{owner}/{repo}/codespaces/devcontainers` | Built-in |
| `github_codespace_get_default_attributes` | `GET /repos/{owner}/{repo}/codespaces/new` | Built-in |
| `github_codespace_check_devcontainer_permissions` | `GET /repos/{owner}/{repo}/codespaces/permissions_check` | Built-in |
| `github_codespace_export` / `github_codespace_get_export` | `POST/GET /user/codespaces/{codespace_name}/exports` | Built-in |
| `github_codespace_publish` | `POST /user/codespaces/{codespace_name}/publish` | Built-in |

The Codespaces namespace exposes user, repository, and organization administration endpoints. Organization operations include listing billed codespaces, listing one member's codespaces, changing organization visibility, adding/removing selected users, and stopping/deleting a member's codespace. These require organization Codespaces permissions; classic PATs require `admin:org`. The current REST endpoint reference does not define log retrieval or port forwarding endpoints; local SSH/tunnel/editor functions remain outside this package's scope.


### Webhooks

| Operation name | GitHub API | Status |
|---|---|---|
| `github_webhook_repository_list` | `GET /repos/{owner}/{repo}/hooks` | Built-in |
| `github_webhook_repository_create` | `POST /repos/{owner}/{repo}/hooks` | Built-in |
| `github_webhook_repository_get` | `GET /repos/{owner}/{repo}/hooks/{hook_id}` | Built-in |
| `github_webhook_repository_update` | `PATCH /repos/{owner}/{repo}/hooks/{hook_id}` | Built-in |
| `github_webhook_repository_delete` | `DELETE /repos/{owner}/{repo}/hooks/{hook_id}` | Built-in |
| `github_webhook_repository_get_config` | `GET /repos/{owner}/{repo}/hooks/{hook_id}/config` | Built-in |
| `github_webhook_repository_update_config` | `PATCH /repos/{owner}/{repo}/hooks/{hook_id}/config` | Built-in |
| `github_webhook_repository_list_deliveries` | `GET /repos/{owner}/{repo}/hooks/{hook_id}/deliveries` | Built-in |
| `github_webhook_repository_get_delivery` | `GET /repos/{owner}/{repo}/hooks/{hook_id}/deliveries/{delivery_id}` | Built-in |
| `github_webhook_repository_redeliver_delivery` | `POST /repos/{owner}/{repo}/hooks/{hook_id}/deliveries/{delivery_id}/attempts` | Built-in |
| `github_webhook_repository_ping` | `POST /repos/{owner}/{repo}/hooks/{hook_id}/pings` | Built-in |
| `github_webhook_repository_test_push` | `POST /repos/{owner}/{repo}/hooks/{hook_id}/tests` | Built-in |
| `github_webhook_organization_list` | `GET /orgs/{org}/hooks` | Built-in |
| `github_webhook_organization_create` | `POST /orgs/{org}/hooks` | Built-in |
| `github_webhook_organization_get` | `GET /orgs/{org}/hooks/{hook_id}` | Built-in |
| `github_webhook_organization_update` | `PATCH /orgs/{org}/hooks/{hook_id}` | Built-in |
| `github_webhook_organization_delete` | `DELETE /orgs/{org}/hooks/{hook_id}` | Built-in |
| `github_webhook_organization_get_config` | `GET /orgs/{org}/hooks/{hook_id}/config` | Built-in |
| `github_webhook_organization_update_config` | `PATCH /orgs/{org}/hooks/{hook_id}/config` | Built-in |
| `github_webhook_organization_list_deliveries` | `GET /orgs/{org}/hooks/{hook_id}/deliveries` | Built-in |
| `github_webhook_organization_get_delivery` | `GET /orgs/{org}/hooks/{hook_id}/deliveries/{delivery_id}` | Built-in |
| `github_webhook_organization_redeliver_delivery` | `POST /orgs/{org}/hooks/{hook_id}/deliveries/{delivery_id}/attempts` | Built-in |
| `github_webhook_organization_ping` | `POST /orgs/{org}/hooks/{hook_id}/pings` | Built-in |

Repository scope has 12 operations, including the dedicated push-test endpoint; organization scope has 11. Both scopes support webhook CRUD, separate config reads/patches, delivery listing and inspection, delivery redelivery, and ping. Delivery list pagination uses GitHub's `cursor` query parameter and Link response header. Organization webhook administration requires organization-owner access; classic PATs require `admin:org_hook`, while fine-grained tokens require the organization Webhooks permission. Repository and organization inbound HTTP receiver processes remain consumer responsibilities.


### Deployments

| Operation name | GitHub API | Status |
|---|---|---|
| `github_deployment_list` | `GET /repos/{owner}/{repo}/deployments` | Built-in |
| `github_deployment_create` | `POST /repos/{owner}/{repo}/deployments` | Built-in |
| `github_deployment_get` | `GET /repos/{owner}/{repo}/deployments/{deployment_id}` | Built-in |
| `github_deployment_delete` | `DELETE /repos/{owner}/{repo}/deployments/{deployment_id}` | Built-in |
| `github_deployment_list_statuses` | `GET /repos/{owner}/{repo}/deployments/{deployment_id}/statuses` | Built-in |
| `github_deployment_create_status` | `POST /repos/{owner}/{repo}/deployments/{deployment_id}/statuses` | Built-in |
| `github_deployment_get_status` | `GET /repos/{owner}/{repo}/deployments/{deployment_id}/statuses/{status_id}` | Built-in |

The namespace supports filtering deployments by commit SHA, ref, task, and environment; creation supports required commit contexts, JSON/string payload, auto-merge, and transient/production environment flags. Statuses support all documented states, log/target URLs, environment metadata, and the auto-inactive policy. Deletion is classified as destructive; GitHub only permits deleting active deployments when the repository has no other deployments. GitHub dispatches deployment events but does not deploy to external servers. Earlier deployment status history is retained for 90 days. Environment CRUD and custom deployment branch policies are implemented separately in `github.environments`; Check Runs are covered by the dedicated `github.checks` namespace.


### Environments

| Operation name | GitHub API | Status |
|---|---|---|
| `github_environment_list` | `GET /repos/{owner}/{repo}/environments` | Built-in |
| `github_environment_get` | `GET /repos/{owner}/{repo}/environments/{environment_name}` | Built-in |
| `github_environment_create_or_update` | `PUT /repos/{owner}/{repo}/environments/{environment_name}` | Built-in |
| `github_environment_delete` | `DELETE /repos/{owner}/{repo}/environments/{environment_name}` | Built-in |
| `github_environment_list_branch_policies` | `GET /repos/{owner}/{repo}/environments/{environment_name}/deployment-branch-policies` | Built-in |
| `github_environment_create_branch_policy` | `POST /repos/{owner}/{repo}/environments/{environment_name}/deployment-branch-policies` | Built-in |
| `github_environment_get_branch_policy` | `GET /repos/{owner}/{repo}/environments/{environment_name}/deployment-branch-policies/{branch_policy_id}` | Built-in |
| `github_environment_update_branch_policy` | `PUT /repos/{owner}/{repo}/environments/{environment_name}/deployment-branch-policies/{branch_policy_id}` | Built-in |
| `github_environment_delete_branch_policy` | `DELETE /repos/{owner}/{repo}/environments/{environment_name}/deployment-branch-policies/{branch_policy_id}` | Built-in |

The namespace supports environment wait timers, up to six user/team reviewers, self-review prevention, and the protected-branch/custom-branch-policy switch. Custom branch patterns are separately created/read/updated/deleted; the environment must have `custom_branch_policies: true` before using those endpoints. Environment deletion and branch-policy deletion are destructive. Environment secrets continue to use the Actions Secrets namespace. Fine-grained tokens need Actions read permission to list/get and Administration write permission to create/update/delete environments or branch policies.


### Checks API

| Operation name | GitHub API | Status |
|---|---|---|
| `github_check_run_list_for_ref` | `GET /repos/{owner}/{repo}/commits/{ref}/check-runs` | Built-in |
| `github_check_run_create` | `POST /repos/{owner}/{repo}/check-runs` | Built-in; GitHub App only |
| `github_check_run_get` | `GET /repos/{owner}/{repo}/check-runs/{check_run_id}` | Built-in |
| `github_check_run_update` | `PATCH /repos/{owner}/{repo}/check-runs/{check_run_id}` | Built-in; GitHub App only |
| `github_check_run_list_annotations` | `GET /repos/{owner}/{repo}/check-runs/{check_run_id}/annotations` | Built-in |
| `github_check_run_rerequest` | `POST /repos/{owner}/{repo}/check-runs/{check_run_id}/rerequest` | Built-in; GitHub App only |
| `github_check_suite_list_for_ref` | `GET /repos/{owner}/{repo}/commits/{ref}/check-suites` | Built-in |
| `github_check_suite_create` | `POST /repos/{owner}/{repo}/check-suites` | Built-in; GitHub App only |
| `github_check_suite_get` | `GET /repos/{owner}/{repo}/check-suites/{check_suite_id}` | Built-in |
| `github_check_suite_list_runs` | `GET /repos/{owner}/{repo}/check-suites/{check_suite_id}/check-runs` | Built-in |
| `github_check_suite_rerequest` | `POST /repos/{owner}/{repo}/check-suites/{check_suite_id}/rerequest` | Built-in; GitHub App only |
| `github_check_suite_update_preferences` | `PATCH /repos/{owner}/{repo}/check-suites/preferences` | Built-in; GitHub App only |

The `github.checks` namespace covers check-run and check-suite reads, writes, annotations, rerequests, and automatic-trigger preferences. Creating/updating/rerequesting is restricted by GitHub to GitHub App authentication with the Checks write permission. PAT/OAuth tokens can read checks but cannot perform these write operations. The package does not create GitHub Apps, mint installation tokens, or manage app credentials; the consumer supplies an appropriate token. Check run annotations are limited to 50 per write request.


### Commit statuses

| Operation name | GitHub API | Status |
|---|---|---|
| `github_commit_status_get_combined` | `GET /repos/{owner}/{repo}/commits/{ref}/status` | Built-in |
| `github_commit_status_list` | `GET /repos/{owner}/{repo}/commits/{ref}/statuses` | Built-in |
| `github_commit_status_create` | `POST /repos/{owner}/{repo}/statuses/{sha}` | Built-in |

The legacy Commit Status API remains separate from Checks. It supports the four states `error`, `failure`, `pending`, and `success`, and is available to repository tokens with Commit statuses read/write permission.


### Retired GitHub APIs

| API family | State | Coverage decision |
|---|---|---|
| Projects (classic) REST API | Sunset April 1, 2025 on GitHub.com | Excluded. The current `gh project` command family uses Projects V2; its supported remote operations are exposed through the typed GraphQL `github.projects` namespace. |

The old Classic Projects REST routes and their GraphQL schema were removed by GitHub. They must not be reintroduced as planned typed functionality. See GitHub's [Projects (classic) sunset notice](https://github.blog/changelog/2024-05-23-sunset-notice-projects-classic/).


### GitHub Packages

| Operation name | GitHub API | Status |
|---|---|---|
| `github_package_organization_list` | `GET /orgs/{org}/packages` | Built-in |
| `github_package_organization_get` | `GET /orgs/{org}/packages/{package_type}/{package_name}` | Built-in |
| `github_package_organization_delete` | `DELETE /orgs/{org}/packages/{package_type}/{package_name}` | Built-in; destructive |
| `github_package_organization_restore` | `POST /orgs/{org}/packages/{package_type}/{package_name}/restore` | Built-in |
| `github_package_organization_list_versions` | `GET /orgs/{org}/packages/{package_type}/{package_name}/versions` | Built-in |
| `github_package_organization_get_version` | `GET /orgs/{org}/packages/{package_type}/{package_name}/versions/{version_id}` | Built-in |
| `github_package_organization_delete_version` | `DELETE /orgs/{org}/packages/{package_type}/{package_name}/versions/{version_id}` | Built-in; destructive |
| `github_package_organization_restore_version` | `POST /orgs/{org}/packages/{package_type}/{package_name}/versions/{version_id}/restore` | Built-in |
| `github_package_organization_list_docker_migration_conflicts` | `GET /orgs/{org}/docker/conflicts` | Built-in |
| `github_package_authenticated_user_list` | `GET /user/packages` | Built-in |
| `github_package_authenticated_user_get` | `GET /user/packages/{package_type}/{package_name}` | Built-in |
| `github_package_authenticated_user_delete` | `DELETE /user/packages/{package_type}/{package_name}` | Built-in; destructive |
| `github_package_authenticated_user_restore` | `POST /user/packages/{package_type}/{package_name}/restore` | Built-in |
| `github_package_authenticated_user_list_versions` | `GET /user/packages/{package_type}/{package_name}/versions` | Built-in |
| `github_package_authenticated_user_get_version` | `GET /user/packages/{package_type}/{package_name}/versions/{version_id}` | Built-in |
| `github_package_authenticated_user_delete_version` | `DELETE /user/packages/{package_type}/{package_name}/versions/{version_id}` | Built-in; destructive |
| `github_package_authenticated_user_restore_version` | `POST /user/packages/{package_type}/{package_name}/versions/{version_id}/restore` | Built-in |
| `github_package_authenticated_user_list_docker_migration_conflicts` | `GET /user/docker/conflicts` | Built-in |
| `github_package_user_list` | `GET /users/{username}/packages` | Built-in |
| `github_package_user_get` | `GET /users/{username}/packages/{package_type}/{package_name}` | Built-in |
| `github_package_user_delete` | `DELETE /users/{username}/packages/{package_type}/{package_name}` | Built-in; destructive |
| `github_package_user_restore` | `POST /users/{username}/packages/{package_type}/{package_name}/restore` | Built-in |
| `github_package_user_list_versions` | `GET /users/{username}/packages/{package_type}/{package_name}/versions` | Built-in |
| `github_package_user_get_version` | `GET /users/{username}/packages/{package_type}/{package_name}/versions/{version_id}` | Built-in |
| `github_package_user_delete_version` | `DELETE /users/{username}/packages/{package_type}/{package_name}/versions/{version_id}` | Built-in; destructive |
| `github_package_user_restore_version` | `POST /users/{username}/packages/{package_type}/{package_name}/versions/{version_id}/restore` | Built-in |
| `github_package_user_list_docker_migration_conflicts` | `GET /users/{username}/docker/conflicts` | Built-in |

The `github.packages` namespace covers package and version metadata lifecycle for organization, authenticated-user, and named-user scopes (27 operations total). It supports `npm`, `maven`, `rubygems`, `docker`, `nuget`, and `container` package types. Scoped npm names and slash-containing container names are encoded as a single path parameter. Package/version deletes are classified as destructive operations.

Fine-grained tokens need the Packages permission matching the action and owner scope. Classic PATs use `read:packages` for reads, `write:packages` for publish-related writes, and `delete:packages` in addition to the required package access for deletes. Some restore operations accept a package token query parameter. GitHub allows deleted packages/versions to be restored only within its documented retention period and subject to namespace availability.

These REST operations manage metadata and package versions; they do not implement registry protocols for pushing/pulling npm, Maven, NuGet, RubyGems, or container layers. Consumers continue to use their registry clients for artifact upload/download.


### Artifact Attestations

| Operation name | GitHub API | Status |
|---|---|---|
| `github_attestation_repository_create` | `POST /repos/{owner}/{repo}/attestations` | Built-in |
| `github_attestation_repository_list` | `GET /repos/{owner}/{repo}/attestations/{subject_digest}` | Built-in |
| `github_attestation_organization_list` | `GET /orgs/{org}/attestations/{subject_digest}` | Built-in |
| `github_attestation_organization_list_bulk` | `POST /orgs/{org}/attestations/bulk-list` | Built-in |
| `github_attestation_organization_delete_bulk` | `POST /orgs/{org}/attestations/delete-request` | Built-in; destructive |
| `github_attestation_organization_delete_by_digest` | `DELETE /orgs/{org}/attestations/digest/{subject_digest}` | Built-in; destructive |
| `github_attestation_organization_delete_by_id` | `DELETE /orgs/{org}/attestations/{attestation_id}` | Built-in; destructive |
| `github_attestation_organization_list_repositories` | `GET /orgs/{org}/attestations/repositories` | Built-in |
| `github_attestation_user_list` | `GET /users/{username}/attestations/{subject_digest}` | Built-in |
| `github_attestation_user_list_bulk` | `POST /users/{username}/attestations/bulk-list` | Built-in |
| `github_attestation_user_delete_bulk` | `POST /users/{username}/attestations/delete-request` | Built-in; destructive |
| `github_attestation_user_delete_by_digest` | `DELETE /users/{username}/attestations/digest/{subject_digest}` | Built-in; destructive |
| `github_attestation_user_delete_by_id` | `DELETE /users/{username}/attestations/{attestation_id}` | Built-in; destructive |
| `github_attestation_download_bundle` | Download the signed `bundle_url` returned by list operations | Built-in; HTTPS host allowlist |

Attestation creation stores a Sigstore bundle, but this SDK does not claim to verify its signature, timestamps, certificate chain, or signer identity. Bundle downloads accept signed URLs only from hosts in the client's `downloadHosts` allowlist, require HTTPS, and never forward GitHub credentials. Fine-grained tokens require the repository Attestations read/write permissions for the respective operations; user/org listing may return only repositories visible to the caller. Local `gh attestation verify` and fetching/verifying the TUF trusted root remain separate coverage work.
