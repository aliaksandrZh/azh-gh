# GitHub API coverage

This document tracks typed operations implemented by this package. Generic REST and GraphQL remain available for documented endpoints without a typed operation.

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
