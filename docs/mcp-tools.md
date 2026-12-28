# MCP tool catalog

This is the complete catalog exposed by `createGitHubMcpTools()` on the current client registry.

- **216 typed tools** are generated from `github.operations.list()`.
- **2 generic tools** are added by the MCP adapter: `github_rest_request` and `github_graphql_query`.
- **Total: 218 tools.**

The names and descriptions below are taken from the registered operation descriptors. Required and optional argument names are listed for every typed tool. The exact JSON Schema (types, enums, nested objects, nullability, and numeric/string/array constraints) is part of each tool descriptor and is shown by `tools.list()`; see [Inspect an exact schema](#inspect-an-exact-schema).

Access labels describe intended operation behavior: **Read** does not change remote state, **Write** may change state, and **Destructive** can delete or irreversibly alter resources. They are descriptive metadata, not an authorization boundary.

## Issues

| Tool | Description | Required arguments | Optional arguments | Access |
|---|---|---|---|---|
| `github_issue_get` | Get an issue by repository and issue number. The response may describe a pull request because GitHub shares issue endpoints. | `owner`, `repo`, `issueNumber` | — | Read |
| `github_issue_list` | List repository issues with state, labels, assignee, creator, date, and pagination filters. GitHub may include pull requests in the result. | `owner`, `repo` | `state`, `labels`, `assignee`, `creator`, `mentioned`, `since`, `sort`, `direction`, `per_page`, `page` | Read |
| `github_issue_create` | Create an issue with optional body, assignees, labels, and milestone. | `owner`, `repo`, `title` | `body`, `assignees`, `labels`, `milestone` | Write |
| `github_issue_update` | Update issue title, body, state, state reason, assignees, labels, or milestone. | `owner`, `repo`, `issueNumber` | `title`, `body`, `state`, `state_reason`, `assignees`, `labels`, `milestone` | Write |
| `github_issue_close` | Close an issue or pull request. | `owner`, `repo`, `issueNumber` | — | Write |
| `github_issue_reopen` | Reopen a closed issue or pull request. | `owner`, `repo`, `issueNumber` | — | Write |
| `github_issue_delete` | Permanently delete an issue using GitHub GraphQL. | `owner`, `repo`, `issueNumber` | — | Destructive |
| `github_issue_list_comments` | List conversation comments on an issue or pull request. | `owner`, `repo`, `issueNumber` | — | Read |
| `github_issue_create_comment` | Create a conversation comment on an issue or pull request. | `owner`, `repo`, `issueNumber`, `body` | — | Write |
| `github_issue_update_comment` | Edit an existing issue or pull request conversation comment. | `owner`, `repo`, `issueNumber`, `commentId`, `body` | — | Write |
| `github_issue_delete_comment` | Delete an issue or pull request conversation comment. | `owner`, `repo`, `issueNumber`, `commentId` | — | Destructive |
| `github_issue_list_labels` | List labels currently applied to an issue or pull request. | `owner`, `repo`, `issueNumber` | — | Read |
| `github_issue_add_labels` | Add labels to an issue without replacing existing labels. | `owner`, `repo`, `issueNumber`, `labels` | — | Write |
| `github_issue_replace_labels` | Replace all labels on an issue. | `owner`, `repo`, `issueNumber`, `labels` | — | Write |
| `github_issue_list_available_assignees` | List repository collaborators who can be assigned to issues. | `owner`, `repo` | — | Read |
| `github_issue_add_assignees` | Add assignees to an issue without replacing existing assignees. | `owner`, `repo`, `issueNumber`, `assignees` | — | Write |
| `github_issue_remove_assignees` | Remove assignees from an issue. | `owner`, `repo`, `issueNumber`, `assignees` | — | Write |
| `github_issue_remove_label` | Remove one label from an issue and return the remaining labels. | `owner`, `repo`, `issueNumber`, `name` | — | Write |
| `github_issue_remove_all_labels` | Remove all labels from an issue. | `owner`, `repo`, `issueNumber` | — | Write |
| `github_issue_lock` | Lock an issue conversation, optionally recording a reason. | `owner`, `repo`, `issueNumber` | `lockReason` | Write |
| `github_issue_unlock` | Unlock an issue conversation. | `owner`, `repo`, `issueNumber` | — | Write |
| `github_issue_list_reactions` | List reactions on an issue or pull request. | `owner`, `repo`, `issueNumber` | — | Read |
| `github_issue_add_reaction` | Add a reaction to an issue or pull request. | `owner`, `repo`, `issueNumber`, `content` | — | Write |
| `github_issue_delete_reaction` | Remove a reaction from an issue or issue comment. | `owner`, `repo`, `issueNumber`, `reactionId` | — | Destructive |
| `github_issue_transfer` | Transfer an issue to a repository owned by another user or organization. | `owner`, `repo`, `issueNumber`, `new_owner` | `new_repository_name` | Write |
| `github_issue_pin` | Pin an issue in a repository. | `owner`, `repo`, `issueNumber` | — | Write |
| `github_issue_unpin` | Unpin an issue in a repository. | `owner`, `repo`, `issueNumber` | — | Write |
| `github_issue_get_parent` | Get the parent issue for a sub-issue. | `owner`, `repo`, `issueNumber` | — | Read |
| `github_issue_list_sub_issues` | List child issues attached to a parent issue. | `owner`, `repo`, `issueNumber` | `per_page`, `page` | Read |
| `github_issue_add_sub_issue` | Attach a child issue to a parent issue. The child issue ID is its numeric GitHub database ID. | `owner`, `repo`, `issueNumber`, `sub_issue_id` | `replace_parent` | Write |
| `github_issue_remove_sub_issue` | Remove a child issue from a parent issue without deleting the child. | `owner`, `repo`, `issueNumber`, `sub_issue_id` | — | Write |
| `github_issue_reprioritize_sub_issue` | Move a child issue before or after another child issue in its parent's ordered sub-issue list. | `owner`, `repo`, `issueNumber`, `sub_issue_id` | `after_id`, `before_id` | Write |
| `github_issue_list_blocked_by` | List the issues that block this issue from being completed. | `owner`, `repo`, `issueNumber` | `per_page`, `page` | Read |
| `github_issue_list_blocking` | List the issues that are blocked by this issue. | `owner`, `repo`, `issueNumber` | `per_page`, `page` | Read |
| `github_issue_add_blocked_by` | Declare that another issue blocks this issue. | `owner`, `repo`, `issueNumber`, `issue_id` | — | Write |
| `github_issue_remove_blocked_by` | Remove a blocking issue relationship. | `owner`, `repo`, `issueNumber`, `issue_id` | — | Write |
| `github_issue_list_issue_types_for_repository` | List issue types available to a repository from its owner. | `owner`, `repo` | — | Read |
| `github_issue_list_available_issue_types` | List issue types available to the authenticated user. | — | — | Read |
| `github_issue_set_issue_type` | Set or clear an issue's type using the GraphQL node ID of the issue type. | `owner`, `repo`, `issueNumber`, `issueTypeNodeId` | — | Write |

## Pull requests

| Tool | Description | Required arguments | Optional arguments | Access |
|---|---|---|---|---|
| `github_pull_request_get` | Get pull request metadata. | `owner`, `repo`, `pullRequestNumber` | — | Read |
| `github_pull_request_list` | List pull requests in a repository with state, head, base, sort, and pagination filters. | `owner`, `repo` | `state`, `head`, `base`, `sort`, `direction`, `per_page`, `page` | Read |
| `github_pull_request_create` | Create a pull request from a head branch into a base branch. | `owner`, `repo`, `title`, `head`, `base` | `body`, `draft`, `maintainer_can_modify` | Write |
| `github_pull_request_update` | Update pull request title, body, state, base branch, or maintainer permissions. | `owner`, `repo`, `pullRequestNumber` | `title`, `body`, `state`, `base`, `maintainer_can_modify` | Write |
| `github_pull_request_close` | Close a pull request without merging it. | `owner`, `repo`, `pullRequestNumber` | — | Write |
| `github_pull_request_reopen` | Reopen a closed pull request. | `owner`, `repo`, `pullRequestNumber` | — | Write |
| `github_pull_request_merge` | Merge a pull request with merge, squash, or rebase strategy. | `owner`, `repo`, `pullRequestNumber` | `merge_method`, `commit_title`, `commit_message`, `sha` | Destructive |
| `github_pull_request_list_files` | List files changed by a pull request, including patch text when available. | `owner`, `repo`, `pullRequestNumber` | — | Read |
| `github_pull_request_list_commits` | List commits included in a pull request. | `owner`, `repo`, `pullRequestNumber` | — | Read |
| `github_pull_request_get_diff` | Get the unified diff for a pull request as plain text. | `owner`, `repo`, `pullRequestNumber` | — | Read |
| `github_pull_request_get_patch` | Get the patch representation for a pull request as plain text. | `owner`, `repo`, `pullRequestNumber` | — | Read |
| `github_pull_request_list_reviews` | List reviews submitted on a pull request. | `owner`, `repo`, `pullRequestNumber` | — | Read |
| `github_pull_request_create_review` | Submit an approve, request-changes, or comment review on a pull request. | `owner`, `repo`, `pullRequestNumber`, `event` | `body`, `commit_id` | Write |
| `github_pull_request_request_reviewers` | Request reviews from users and teams on a pull request. | `owner`, `repo`, `pullRequestNumber` | `reviewers`, `team_reviewers` | Write |
| `github_pull_request_remove_reviewers` | Remove requested reviewers from a pull request. | `owner`, `repo`, `pullRequestNumber` | `reviewers`, `team_reviewers` | Write |
| `github_pull_request_mark_ready` | Convert a draft pull request to ready for review. | `owner`, `repo`, `pullRequestNumber` | — | Write |
| `github_pull_request_convert_to_draft` | Convert an open pull request to draft state. | `owner`, `repo`, `pullRequestNumber` | — | Write |
| `github_pull_request_update_branch` | Update a pull request branch with the latest base branch changes. | `owner`, `repo`, `pullRequestNumber` | `expected_head_sha` | Write |
| `github_pull_request_revert` | Create a new pull request that reverts the changes from a merged pull request. | `owner`, `repo`, `pullRequestNumber` | `title`, `body`, `draft` | Write |
| `github_pull_request_enable_auto_merge` | Enable GitHub auto-merge for a pull request after required checks and reviews pass. | `owner`, `repo`, `pullRequestNumber` | `mergeMethod`, `expectedHeadSha`, `commitHeadline`, `commitBody`, `includeStack`, `authorEmail` | Write |
| `github_pull_request_disable_auto_merge` | Disable GitHub auto-merge for a pull request. | `owner`, `repo`, `pullRequestNumber` | `includeStack` | Write |
| `github_pull_request_list_check_runs` | List check runs associated with the current head commit of a pull request. | `owner`, `repo`, `pullRequestNumber` | `check_name`, `status`, `filter`, `per_page`, `page` | Read |
| `github_pull_request_get_commit_status` | Get the combined commit status for the current head commit of a pull request. | `owner`, `repo`, `pullRequestNumber` | — | Read |
| `github_pull_request_get_merge_metadata` | Get GraphQL mergeability, merge-state, review-decision, merge commit, and auto-merge metadata for a pull request. | `owner`, `repo`, `pullRequestNumber` | — | Read |
| `github_pull_request_list_status_check_rollup_contexts` | List every check run and commit status context in the pull request status rollup using bounded GraphQL cursor pagination. | `owner`, `repo`, `pullRequestNumber` | — | Read |
| `github_pull_request_list_check_suites` | List check suites associated with the current pull request head commit. | `owner`, `repo`, `pullRequestNumber` | `app_id`, `check_name`, `per_page`, `page` | Read |

## Reviews

| Tool | Description | Required arguments | Optional arguments | Access |
|---|---|---|---|---|
| `github_review_list_comments` | List inline review comments on a pull request. | `owner`, `repo`, `pullRequestNumber` | — | Read |
| `github_review_create_inline_comment` | Create an inline review comment on a pull request diff. | `owner`, `repo`, `pullRequestNumber`, `body`, `path`, `commit_id`, `line` | `side`, `start_line`, `start_side` | Write |
| `github_review_reply_to_comment` | Reply to an existing inline review comment. | `owner`, `repo`, `pullRequestNumber`, `commentId`, `body` | — | Write |
| `github_review_update_comment` | Update the body of an inline review comment. | `owner`, `repo`, `commentId`, `body` | — | Write |
| `github_review_delete_comment` | Delete an inline review comment. | `owner`, `repo`, `commentId` | — | Destructive |
| `github_review_dismiss` | Dismiss a pull request review with a required explanation. | `reviewNodeId`, `message` | — | Write |
| `github_review_list_threads` | List review threads, including resolution state and inline comments, for a pull request. | `owner`, `repo`, `pullRequestNumber` | — | Read |
| `github_review_resolve_thread` | Resolve a pull request review thread by its GraphQL node ID. | `threadId` | — | Write |
| `github_review_unresolve_thread` | Reopen a resolved pull request review thread. | `threadId` | — | Write |
| `github_review_list_comment_reactions` | List reactions on an inline pull request review comment. | `owner`, `repo`, `commentId` | — | Read |
| `github_review_add_comment_reaction` | Add a reaction to an inline pull request review comment. | `owner`, `repo`, `commentId`, `content` | — | Write |
| `github_review_delete_comment_reaction` | Remove a reaction from an inline pull request review comment. | `owner`, `repo`, `commentId`, `reactionId` | — | Destructive |
| `github_review_list_thread_comments` | List every comment in a review thread using bounded GraphQL cursor pagination. | `threadId` | — | Read |

## Repositories

| Tool | Description | Required arguments | Optional arguments | Access |
|---|---|---|---|---|
| `github_repository_get` | Get repository metadata by owner and repository name. | `owner`, `repo` | — | Read |
| `github_repository_list_for_authenticated_user` | List repositories visible to the authenticated GitHub user. | — | `type`, `sort`, `direction`, `per_page`, `page` | Read |
| `github_repository_create` | Create a repository for the authenticated user or an organization. | `name` | `organization`, `body` | Write |
| `github_repository_update` | Update repository settings and metadata. | `owner`, `repo`, `body` | — | Write |
| `github_repository_delete` | Permanently delete a repository. | `owner`, `repo` | — | Destructive |
| `github_repository_fork` | Create a fork of a repository. | `owner`, `repo` | `organization`, `name`, `default_branch_only` | Write |
| `github_repository_list_branches` | List branches in a repository. | `owner`, `repo` | `protected`, `per_page`, `page` | Read |
| `github_repository_get_branch` | Get a branch and its latest commit metadata. | `owner`, `repo`, `branch` | — | Read |
| `github_repository_create_branch` | Create a branch ref at an existing commit SHA. | `owner`, `repo`, `branch`, `sha` | — | Write |
| `github_repository_compare` | Compare two commits, branches, or tags. | `owner`, `repo`, `base`, `head` | — | Read |
| `github_repository_get_content` | Get a file or directory from repository contents. | `owner`, `repo`, `path` | `ref` | Read |
| `github_repository_create_or_update_file` | Create or update a file in a repository through the contents API. | `owner`, `repo`, `path`, `content`, `message` | `contentEncoding`, `sha`, `branch` | Write |
| `github_repository_delete_file` | Delete a file from a repository. | `owner`, `repo`, `path`, `message`, `sha` | `branch` | Destructive |
| `github_repository_get_topics` | List repository topics. | `owner`, `repo` | — | Read |
| `github_repository_replace_topics` | Replace all repository topics with the supplied list. | `owner`, `repo`, `names` | — | Write |
| `github_repository_search` | Search repositories visible to the authenticated user. | `query` | `sort`, `order`, `per_page`, `page` | Read |
| `github_repository_rename` | Rename a repository. | `owner`, `repo`, `name` | — | Write |
| `github_repository_archive` | Archive a repository, making it read-only. | `owner`, `repo` | — | Write |
| `github_repository_unarchive` | Unarchive a repository. | `owner`, `repo` | — | Write |
| `github_repository_sync_fork` | Sync a fork with its upstream repository. | `owner`, `repo`, `branch` | — | Write |
| `github_repository_list_tags` | List repository tags. | `owner`, `repo` | `per_page`, `page` | Read |
| `github_repository_list_commits` | List commits in a repository with optional path, branch, author, and date filters. | `owner`, `repo` | `sha`, `path`, `author`, `since`, `until`, `per_page`, `page` | Read |
| `github_repository_get_commit` | Get a commit by SHA or ref. | `owner`, `repo`, `ref` | — | Read |
| `github_repository_create_ref` | Create a Git ref. | `owner`, `repo`, `ref`, `sha` | — | Write |
| `github_repository_update_ref` | Move an existing Git ref to a different commit. | `owner`, `repo`, `ref`, `sha` | `force` | Write |
| `github_repository_delete_ref` | Delete a Git ref. | `owner`, `repo`, `ref` | — | Destructive |
| `github_repository_list_collaborators` | List collaborators and their repository permissions. | `owner`, `repo` | `affiliation`, `per_page`, `page` | Read |
| `github_repository_add_collaborator` | Invite or add a user as a repository collaborator. | `owner`, `repo`, `username` | `permission` | Write |
| `github_repository_remove_collaborator` | Remove a collaborator from a repository. | `owner`, `repo`, `username` | — | Destructive |
| `github_repository_list_deploy_keys` | List SSH deploy keys installed on a repository. | `owner`, `repo` | — | Read |
| `github_repository_add_deploy_key` | Add an SSH deploy key to a repository. | `owner`, `repo`, `title`, `key` | `read_only` | Write |
| `github_repository_delete_deploy_key` | Delete an SSH deploy key from a repository. | `owner`, `repo`, `keyId` | — | Destructive |
| `github_repository_list_autolinks` | List repository autolinks. | `owner`, `repo` | — | Read |
| `github_repository_create_autolink` | Create an autolink reference for external issue or ticket IDs. | `owner`, `repo`, `key_prefix`, `url_template` | `is_alphanumeric` | Write |
| `github_repository_delete_autolink` | Delete a repository autolink reference. | `owner`, `repo`, `autolinkId` | — | Destructive |
| `github_repository_get_languages` | Get the bytes of code written in each language in a repository. | `owner`, `repo` | — | Read |
| `github_repository_list_contributors` | List repository contributors, optionally including anonymous contributors. | `owner`, `repo` | `anon`, `per_page`, `page` | Read |
| `github_repository_get_branch_protection` | Get branch protection settings for a branch. | `owner`, `repo`, `branch` | — | Read |
| `github_repository_update_branch_protection` | Replace branch protection settings with the provided GitHub branch-protection payload. | `owner`, `repo`, `branch`, `protection` | — | Write |
| `github_repository_delete_branch_protection` | Remove all branch protection settings from a branch. | `owner`, `repo`, `branch` | — | Destructive |
| `github_repository_are_vulnerability_alerts_enabled` | Check whether repository vulnerability alerts are enabled. | `owner`, `repo` | — | Read |
| `github_repository_enable_vulnerability_alerts` | Enable vulnerability alerts and the dependency graph for a repository. | `owner`, `repo` | — | Write |
| `github_repository_disable_vulnerability_alerts` | Disable vulnerability alerts and the dependency graph for a repository. | `owner`, `repo` | — | Destructive |
| `github_repository_are_automated_security_fixes_enabled` | Check whether Dependabot security updates are enabled for a repository. | `owner`, `repo` | — | Read |
| `github_repository_enable_automated_security_fixes` | Enable Dependabot security updates for a repository. | `owner`, `repo` | — | Write |
| `github_repository_disable_automated_security_fixes` | Disable Dependabot security updates for a repository. | `owner`, `repo` | — | Destructive |

## Search

| Tool | Description | Required arguments | Optional arguments | Access |
|---|---|---|---|---|
| `github_search_repositories` | Search repositories using GitHub repository qualifiers. | `query` | `sort`, `order`, `per_page`, `page` | Read |
| `github_search_code` | Search code using GitHub code-search qualifiers. | `query` | `sort`, `order`, `per_page`, `page` | Read |
| `github_search_issues` | Search issues using GitHub issue-search qualifiers. | `query` | `sort`, `order`, `per_page`, `page`, `advanced_search`, `search_type` | Read |
| `github_search_pull_requests` | Search pull requests using GitHub issue-search qualifiers. | `query` | `sort`, `order`, `per_page`, `page`, `advanced_search`, `search_type` | Read |
| `github_search_commits` | Search commits using GitHub commit-search qualifiers. | `query` | `sort`, `order`, `per_page`, `page` | Read |
| `github_search_users` | Search public GitHub users using GitHub user-search qualifiers. | `query` | `sort`, `order`, `per_page`, `page` | Read |

## Discussions

| Tool | Description | Required arguments | Optional arguments | Access |
|---|---|---|---|---|
| `github_discussion_list_categories` | List the discussion categories configured for a repository. | `owner`, `repo` | — | Read |
| `github_discussion_list` | List repository discussions, optionally filtered by category, using bounded cursor pagination. | `owner`, `repo` | `categoryId` | Read |
| `github_discussion_get` | Get a discussion by repository owner, name, and number. | `owner`, `repo`, `number` | — | Read |
| `github_discussion_create` | Create a discussion in a repository using a category node ID. | `owner`, `repo`, `categoryId`, `title`, `body` | — | Write |
| `github_discussion_update` | Update a discussion title, body, or category using its GraphQL node ID. | `discussionId` | `title`, `body`, `categoryId` | Write |
| `github_discussion_list_comments` | List top-level comments on a discussion using bounded cursor pagination. | `discussionId` | — | Read |
| `github_discussion_create_comment` | Create a top-level Markdown comment on a discussion. | `discussionId`, `body` | — | Write |
| `github_discussion_reply_to_comment` | Reply to an existing discussion comment using its node ID. | `discussionId`, `replyToId`, `body` | — | Write |
| `github_discussion_mark_comment_as_answer` | Mark a comment as the accepted answer in an answerable discussion category. | `commentId` | — | Write |
| `github_discussion_unmark_comment_as_answer` | Remove the accepted-answer mark from a comment in an answerable discussion category. | `commentId` | — | Write |
| `github_discussion_add_reaction` | Add a reaction to a discussion or discussion comment and return the created reaction. | `subjectId`, `content` | — | Write |
| `github_discussion_update_comment` | Update the Markdown body of a discussion comment. | `commentId`, `body` | — | Write |
| `github_discussion_delete_comment` | Delete a discussion comment. GitHub may retain a deletion marker when it has replies. | `commentId` | — | Destructive |
| `github_discussion_list_reactions` | List reactions on a discussion or discussion comment using bounded cursor pagination. | `subjectId` | — | Read |
| `github_discussion_remove_reaction` | Remove the authenticated user's reaction from a discussion or discussion comment. | `subjectId`, `content` | — | Write |

## Projects V2

| Tool | Description | Required arguments | Optional arguments | Access |
|---|---|---|---|---|
| `github_project_list` | List organization or user Projects V2 using cursor pagination. | `owner` | `ownerType` | Read |
| `github_project_get` | Get an organization or user Projects V2 project by owner and project number. | `owner`, `number` | `ownerType` | Read |
| `github_project_create` | Create a Projects V2 project for an organization or user. | `owner`, `title` | `ownerType`, `shortDescription` | Write |
| `github_project_copy` | Copy a Projects V2 project to an organization or user owner. | `projectId`, `ownerId`, `title` | `includeDraftIssues` | Write |
| `github_project_update` | Update a Projects V2 title, description, README, visibility, or closed state. | `projectId` | `title`, `shortDescription`, `readme`, `public`, `closed` | Write |
| `github_project_close` | Close a Projects V2 project. | `projectId` | — | Write |
| `github_project_delete` | Permanently delete a Projects V2 project. | `projectId` | — | Destructive |
| `github_project_list_fields` | List built-in and custom fields configured on a Projects V2 project. | `projectId` | — | Read |
| `github_project_create_field` | Create a custom text, number, date, single-select, multi-select, or iteration field. | `projectId`, `name`, `dataType` | `singleSelectOptions`, `multiSelectOptions`, `iterationConfiguration` | Write |
| `github_project_update_field` | Update a project field name, select options, or iteration configuration. | `fieldId` | `name`, `singleSelectOptions`, `multiSelectOptions`, `iterationConfiguration` | Write |
| `github_project_delete_field` | Delete a custom field from a Projects V2 project. | `fieldId` | — | Destructive |
| `github_project_list_items` | List issues, pull requests, and draft issues included in a Projects V2 project. | `projectId` | — | Read |
| `github_project_add_item` | Add an issue or pull request to a Projects V2 project by content node ID. | `projectId`, `contentId` | — | Write |
| `github_project_update_item_field` | Set exactly one supported text, number, date, select, or iteration field value. | `projectId`, `itemId`, `fieldId`, `value` | — | Write |
| `github_project_update_item_position` | Move a Projects V2 item after another item, or to the top when afterId is omitted. | `projectId`, `itemId` | `afterId` | Write |
| `github_project_archive_item` | Archive an item in a Projects V2 project. | `projectId`, `itemId` | — | Write |
| `github_project_unarchive_item` | Unarchive an item in a Projects V2 project. | `projectId`, `itemId` | — | Write |
| `github_project_delete_item` | Permanently remove an item from a Projects V2 project. | `projectId`, `itemId` | — | Destructive |
| `github_project_create_draft_issue` | Create a draft issue directly inside a Projects V2 project. | `projectId`, `title` | `body` | Write |
| `github_project_link_repository` | Link a repository to a Projects V2 project. | `projectId`, `repositoryId` | — | Write |
| `github_project_unlink_repository` | Unlink a repository from a Projects V2 project. | `projectId`, `repositoryId` | — | Write |
| `github_project_mark_as_template` | Mark an organization-owned Projects V2 project as a template. | `projectId` | — | Write |
| `github_project_unmark_as_template` | Remove template status from an organization-owned Projects V2 project. | `projectId` | — | Write |

## Labels

| Tool | Description | Required arguments | Optional arguments | Access |
|---|---|---|---|---|
| `github_label_list` | List all labels configured for a repository. | `owner`, `repo` | `per_page`, `page` | Read |
| `github_label_get` | Get a repository label by its current name. | `owner`, `repo`, `name` | — | Read |
| `github_label_create` | Create a repository label with a name and hexadecimal color. | `owner`, `repo`, `name`, `color` | `description` | Write |
| `github_label_update` | Rename a repository label or update its color or description. | `owner`, `repo`, `name` | `newName`, `color`, `description` | Write |
| `github_label_delete` | Delete a label from a repository. | `owner`, `repo`, `name` | — | Destructive |

## Checks

| Tool | Description | Required arguments | Optional arguments | Access |
|---|---|---|---|---|
| `github_check_run_list_for_ref` | List check runs for a branch, tag, or commit SHA. GitHub App tokens require the Checks: read repository permission; authenticated users can read checks when their credential can access the repository. | `owner`, `repo`, `ref` | `check_name`, `status`, `filter`, `app_id`, `per_page`, `page` | Read |
| `github_check_run_create` | Create a check run. GitHub restricts Checks API writes to GitHub Apps; requires the Checks: write repository permission. OAuth Apps and authenticated user tokens cannot create check runs. | `owner`, `repo`, `name`, `head_sha` | `details_url`, `external_id`, `status`, `started_at`, `conclusion`, `completed_at`, `output`, `actions` | Write |
| `github_check_run_get` | Get a check run by ID. GitHub App tokens require the Checks: read repository permission; authenticated users can read checks when their credential can access the repository. | `owner`, `repo`, `checkRunId` | — | Read |
| `github_check_run_update` | Update a check run. GitHub restricts Checks API writes to GitHub Apps; requires the Checks: write repository permission. OAuth Apps and authenticated user tokens cannot update check runs. | `owner`, `repo`, `checkRunId` | `name`, `details_url`, `external_id`, `status`, `started_at`, `conclusion`, `completed_at`, `output`, `actions` | Write |
| `github_check_run_list_annotations` | List annotations produced by a check run. GitHub App tokens require the Checks: read repository permission; authenticated users can read checks when their credential can access the repository. | `owner`, `repo`, `checkRunId` | `per_page`, `page` | Read |
| `github_check_run_rerequest` | Request that GitHub reruns a check run. GitHub restricts Checks API writes to GitHub Apps; requires the Checks: write repository permission. OAuth Apps and authenticated user tokens cannot use this endpoint. | `owner`, `repo`, `checkRunId` | — | Write |
| `github_check_suite_list_for_ref` | List check suites for a branch, tag, or commit SHA. GitHub App tokens require the Checks: read repository permission; authenticated users can read checks when their credential can access the repository. | `owner`, `repo`, `ref` | `app_id`, `check_name`, `per_page`, `page` | Read |
| `github_check_suite_create` | Create a check suite manually. GitHub restricts Checks API writes to GitHub Apps; requires the Checks: write repository permission. OAuth Apps and personal access tokens (classic) cannot use this endpoint. | `owner`, `repo`, `head_sha` | — | Write |
| `github_check_suite_get` | Get a check suite by ID. GitHub App tokens require the Checks: read repository permission; authenticated users can read checks when their credential can access the repository. | `owner`, `repo`, `checkSuiteId` | — | Read |
| `github_check_suite_list_runs` | List check runs belonging to a check suite. GitHub App tokens require the Checks: read repository permission; authenticated users can read checks when their credential can access the repository. | `owner`, `repo`, `checkSuiteId` | `check_name`, `status`, `filter`, `per_page`, `page` | Read |
| `github_check_suite_rerequest` | Request that GitHub reruns all checks in a suite. GitHub restricts Checks API writes to GitHub Apps; requires the Checks: write repository permission. OAuth Apps and authenticated user tokens cannot use this endpoint. | `owner`, `repo`, `checkSuiteId` | — | Write |
| `github_check_suite_update_preferences` | Change automatic check suite triggers. GitHub restricts Checks API writes to GitHub Apps; requires the Checks: write repository permission. OAuth Apps and authenticated user tokens cannot use this endpoint. | `owner`, `repo`, `auto_trigger_checks` | — | Write |

## Commit statuses

| Tool | Description | Required arguments | Optional arguments | Access |
|---|---|---|---|---|
| `github_commit_status_get_combined` | Get the combined legacy commit status for a reference, including its aggregate state and latest status contexts. Users need repository pull access; GitHub App and fine-grained personal access tokens require Commit statuses: read. Public repository status can be read anonymously. | `owner`, `repo`, `ref` | `per_page`, `page` | Read |
| `github_commit_status_list` | List legacy commit statuses for a reference in reverse chronological order. Users need repository pull access; GitHub App and fine-grained personal access tokens require Commit statuses: read. Public repository status can be read anonymously. | `owner`, `repo`, `ref` | `per_page`, `page` | Read |
| `github_commit_status_create` | Create a legacy commit status context for a reference. Requires push access; GitHub App and fine-grained personal access tokens require Commit statuses: write. OAuth Apps can use the repo:status scope for targeted status access. | `owner`, `repo`, `ref`, `state` | `target_url`, `description`, `context` | Write |

## Actions

| Tool | Description | Required arguments | Optional arguments | Access |
|---|---|---|---|---|
| `github_actions_list_workflows` | List workflows configured in a repository. | `owner`, `repo` | `per_page`, `page` | Read |
| `github_actions_get_workflow` | Get workflow metadata by workflow ID or workflow file name. | `owner`, `repo`, `workflowId` | — | Read |
| `github_actions_dispatch_workflow` | Dispatch a workflow run on the supplied branch, tag, or commit ref. | `owner`, `repo`, `workflowId`, `ref` | `inputs` | Write |
| `github_actions_enable_workflow` | Enable a disabled workflow. | `owner`, `repo`, `workflowId` | — | Write |
| `github_actions_disable_workflow` | Disable a workflow in a repository. | `owner`, `repo`, `workflowId` | — | Write |
| `github_actions_list_runs` | List workflow runs, optionally filtered by workflow, branch, event, status, or actor. | `owner`, `repo` | `workflowId`, `branch`, `event`, `status`, `actor`, `created`, `check_suite_id`, `head_sha`, `exclude_pull_requests`, `per_page`, `page` | Read |
| `github_actions_get_run` | Get workflow run metadata and conclusion. | `owner`, `repo`, `runId` | `exclude_pull_requests` | Read |
| `github_actions_cancel_run` | Cancel an in-progress workflow run. | `owner`, `repo`, `runId` | — | Write |
| `github_actions_rerun` | Re-run all jobs in a workflow run. | `owner`, `repo`, `runId` | `enable_debug_logging` | Write |
| `github_actions_rerun_failed_jobs` | Re-run only failed jobs in a workflow run. | `owner`, `repo`, `runId` | `enable_debug_logging` | Write |
| `github_actions_list_jobs` | List jobs for a workflow run. | `owner`, `repo`, `runId` | `filter`, `per_page`, `page` | Read |
| `github_actions_get_job` | Get an Actions job and its step metadata. | `owner`, `repo`, `jobId` | — | Read |
| `github_actions_rerun_job` | Re-run one workflow job and its dependent jobs. Optional debug logging and debugger settings are passed to GitHub. | `owner`, `repo`, `jobId` | `enable_debug_logging`, `enable_debugger` | Write |
| `github_actions_force_cancel_run` | Force-cancel a workflow run, bypassing conditions such as always(). Use only after normal cancellation is unresponsive. | `owner`, `repo`, `runId` | — | Destructive |
| `github_actions_delete_run` | Delete a workflow run and its associated metadata. | `owner`, `repo`, `runId` | — | Destructive |
| `github_actions_delete_run_logs` | Delete all log files associated with a workflow run. | `owner`, `repo`, `runId` | — | Destructive |
| `github_actions_approve_run` | Approve a workflow run triggered by a pull request from a public fork of a first-time contributor. | `owner`, `repo`, `runId` | — | Write |
| `github_actions_list_run_approvals` | List review history for a workflow run, including approval state and reviewer. | `owner`, `repo`, `runId` | — | Read |
| `github_actions_get_pending_deployments` | List deployment environments that are waiting for protection rules or reviewer approval for a workflow run. | `owner`, `repo`, `runId` | — | Read |
| `github_actions_review_pending_deployments` | Approve or reject pending environment deployments for a workflow run. Requires the current user to be a required reviewer and Deployments: write permission; GitHub also requires a comment. | `owner`, `repo`, `runId`, `environment_ids`, `state`, `comment` | — | Write |
| `github_actions_get_run_attempt` | Get workflow run metadata for a specific attempt number. | `owner`, `repo`, `runId`, `attemptNumber` | `exclude_pull_requests` | Read |
| `github_actions_list_jobs_for_run_attempt` | List jobs for a specific workflow run attempt. | `owner`, `repo`, `runId`, `attemptNumber` | `per_page`, `page` | Read |
| `github_actions_download_run_attempt_logs` | Download logs for one workflow run attempt. Redirects are validated and GitHub credentials are never forwarded to storage hosts. | `owner`, `repo`, `runId`, `attemptNumber` | — | Read |
| `github_actions_list_artifacts` | List artifacts for a repository or a specific workflow run. | `owner`, `repo` | `runId`, `per_page`, `page` | Read |
| `github_actions_watch_run` | Poll a workflow run until it completes. Polling is bounded by timeoutMs and can be cancelled. | `owner`, `repo`, `runId` | `intervalMs`, `timeoutMs` | Read |
| `github_actions_download_artifact` | Download an Actions artifact archive. Redirects are validated and GitHub credentials are never forwarded to storage hosts. | `owner`, `repo`, `artifactId` | — | Read |
| `github_actions_download_job_logs` | Download the log archive for a workflow job. Redirects are validated and GitHub credentials are never forwarded to storage hosts. | `owner`, `repo`, `jobId` | — | Read |
| `github_actions_download_run_logs` | Download the logs archive for a workflow run. Redirects are validated and GitHub credentials are never forwarded to storage hosts. | `owner`, `repo`, `runId` | — | Read |

## Generic tools

### `github_rest_request`

Calls a GitHub REST API endpoint relative to the configured host. Supports `GET`, `HEAD`, `POST`, `PUT`, `PATCH`, and `DELETE`. It can modify or delete remote resources; use a typed tool when one is available.

Required arguments:

- `method`: string; one of `GET`, `HEAD`, `POST`, `PUT`, `PATCH`, `DELETE`.
- `path`: non-empty API-relative path beginning with `/`.

Optional arguments:

- `query`: object containing query parameters.
- `headers`: object whose values are strings. Authentication and host-managed headers (`authorization`, `host`, `user-agent`, `x-github-api-version`) cannot be overridden.
- `body`: JSON object or text string. `GET` and `HEAD` reject a body.

The input object rejects additional top-level properties.

### `github_graphql_query`

Executes a GitHub GraphQL query or mutation against the configured GraphQL endpoint.

Required arguments:

- `query`: non-empty GraphQL document.

Optional arguments:

- `operationName`: non-empty operation name.
- `variables`: object containing GraphQL variables.

The input object rejects additional top-level properties. The result retains GraphQL errors and partial data where available.

## Inspect an exact schema

Every descriptor returned by `tools.list()` includes the canonical JSON Schema used to validate that tool's input. This includes property types, required fields, enum values, nested object/array shapes, nullability, and constraints; the table above is a concise index, not a replacement for that schema.

```ts
const tools = createGitHubMcpTools({ github });

const tool = tools.list().find(item => item.name === "github_issue_create");
if (tool === undefined) {
  throw new Error("Tool is not registered");
}

console.log(JSON.stringify({
  name: tool.name,
  description: tool.description,
  inputSchema: tool.inputSchema,
  annotations: tool.annotations,
}, null, 2));
```

To export the complete machine-readable catalog:

```ts
console.log(JSON.stringify(tools.list(), null, 2));
```

## Access annotations

Typed tools map registry access metadata to MCP annotations:

- **Read**: `readOnlyHint: true`, `idempotentHint: true`.
- **Write**: `readOnlyHint: false`.
- **Destructive**: `destructiveHint: true`.

The generic REST and GraphQL tools are marked as potentially mutating/open-world. Annotations describe intent; the consumer must still authenticate and authorize callers before exposing tools.


## Coverage and security notes

Only typed operations currently present in the composed client's registry are listed above. The additional generic REST/GraphQL tools do not make unimplemented roadmap domains typed. See [the complete typed/generic/planned matrix](coverage.md) for explicit domain status and API mapping, and [the security guide](security.md) for caller authorization and credential boundaries.
