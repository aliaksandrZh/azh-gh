# GitHub API coverage

This document tracks typed operations implemented by this package. Generic REST and GraphQL remain available for documented endpoints without a typed operation.

## Domain coverage

| Domain | Typed operations | Coverage |
| --- | ---: | --- |
| Issues | 39 | Issue lifecycle, comments, labels/assignees, locks, reactions, transfer, pinning, milestone references, sub-issues, blocking relationships, and issue types |
| Pull requests | 26 | Pull request lifecycle/merge, files/commits/diff/patch, reviews/reviewers, draft/ready, branch update, revert, auto-merge, and head checks/status |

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
