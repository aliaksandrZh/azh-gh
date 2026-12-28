import type { GitHubApiRecord } from "../issue/issue.types.ts";
import type { GitHubPaginationResult } from "../../client/github-api-types.ts";

export type GitHubProjectOwnerType = "organization" | "user";

export interface GitHubProjectV2 extends GitHubApiRecord {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly shortDescription?: string | null;
  readonly readme?: string | null;
  readonly url: string;
  readonly closed: boolean;
  readonly public: boolean;
}

export interface GitHubProjectV2BaseField extends GitHubApiRecord {
  readonly id: string;
  readonly name: string;
  readonly __typename: string;
  readonly dataType?: string;
}

export interface GitHubProjectV2SingleSelectOption extends GitHubApiRecord {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly color: string;
}

export interface GitHubProjectV2SingleSelectFieldOptionInput {
  readonly id?: string;
  readonly name: string;
  readonly description: string;
  readonly color: string;
}

export interface GitHubProjectV2Field extends GitHubProjectV2BaseField {
  readonly __typename: "ProjectV2Field";
  readonly dataType: "TEXT" | "NUMBER" | "DATE" | string;
}

export interface GitHubProjectV2SingleSelectField extends GitHubProjectV2BaseField {
  readonly __typename: "ProjectV2SingleSelectField";
  readonly options: readonly GitHubProjectV2SingleSelectOption[];
}

export interface GitHubProjectV2MultiSelectField extends GitHubProjectV2BaseField {
  readonly __typename: "ProjectV2MultiSelectField";
  readonly multiSelectOptions: readonly GitHubProjectV2SingleSelectOption[];
}

export interface GitHubProjectV2Iteration extends GitHubApiRecord {
  readonly id: string;
  readonly title: string;
  readonly startDate: string;
  readonly duration: number;
}

export interface GitHubProjectV2IterationField extends GitHubProjectV2BaseField {
  readonly __typename: "ProjectV2IterationField";
  readonly configuration: {
    readonly startDate: string;
    readonly duration: number;
    readonly iterations: readonly GitHubProjectV2Iteration[];
  };
}

export type GitHubProjectV2FieldConfiguration =
  | GitHubProjectV2Field
  | GitHubProjectV2SingleSelectField
  | GitHubProjectV2MultiSelectField
  | GitHubProjectV2IterationField;

export interface GitHubProjectV2IssueContent extends GitHubApiRecord {
  readonly __typename: "Issue";
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly url: string;
}

export interface GitHubProjectV2PullRequestContent extends GitHubApiRecord {
  readonly __typename: "PullRequest";
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly url: string;
}

export interface GitHubProjectV2DraftIssueContent extends GitHubApiRecord {
  readonly __typename: "DraftIssue";
  readonly id: string;
  readonly title: string;
  readonly body: string;
}

export type GitHubProjectV2ItemContent =
  | GitHubProjectV2IssueContent
  | GitHubProjectV2PullRequestContent
  | GitHubProjectV2DraftIssueContent;

export interface GitHubProjectV2Item extends GitHubApiRecord {
  readonly id: string;
  readonly type: "ISSUE" | "PULL_REQUEST" | "DRAFT_ISSUE" | "REDACTED" | string;
  readonly isArchived?: boolean;
  readonly content?: GitHubProjectV2ItemContent | null;
}

export type GitHubProjectsPaginationResult<TItem> = GitHubPaginationResult<TItem>;

export interface GitHubProjectOwnerInput {
  readonly owner: string;
  /** Defaults to organization for backwards compatibility. */
  readonly ownerType?: GitHubProjectOwnerType;
}

export interface GitHubProjectIdentity extends GitHubProjectOwnerInput {
  readonly number: number;
}

export interface GitHubProjectCreateInput extends GitHubProjectOwnerInput {
  readonly title: string;
  readonly shortDescription?: string;
}

export interface GitHubProjectUpdateInput {
  readonly projectId: string;
  readonly title?: string;
  readonly shortDescription?: string;
  readonly readme?: string;
  readonly public?: boolean;
  readonly closed?: boolean;
}

export interface GitHubProjectNodeIdentity {
  readonly projectId: string;
}

export interface GitHubProjectItemIdentity extends GitHubProjectNodeIdentity {
  readonly itemId: string;
}

export interface GitHubProjectItemAddInput extends GitHubProjectNodeIdentity {
  readonly contentId: string;
}

export interface GitHubProjectFieldValue {
  readonly date?: string;
  readonly iterationId?: string;
  readonly multiSelectOptionIds?: readonly string[];
  readonly number?: number;
  readonly singleSelectOptionId?: string;
  readonly text?: string;
}

export interface GitHubProjectItemFieldUpdateInput extends GitHubProjectItemIdentity {
  readonly fieldId: string;
  readonly value: GitHubProjectFieldValue;
}

export interface GitHubProjectDraftIssueCreateInput extends GitHubProjectNodeIdentity {
  readonly title: string;
  readonly body?: string;
}

export interface GitHubProjectItemPositionInput extends GitHubProjectItemIdentity {
  readonly afterId?: string;
}


export interface GitHubProjectV2IterationInput {
  readonly id?: string;
  readonly title: string;
  readonly startDate: string;
  readonly duration: number;
}

export interface GitHubProjectV2IterationFieldConfigurationInput {
  readonly startDate: string;
  readonly duration: number;
  readonly iterations: readonly GitHubProjectV2IterationInput[];
}

export interface GitHubProjectFieldCreateInput extends GitHubProjectNodeIdentity {
  readonly name: string;
  readonly dataType:
    | "TEXT"
    | "NUMBER"
    | "DATE"
    | "SINGLE_SELECT"
    | "MULTI_SELECT"
    | "ITERATION";
  readonly singleSelectOptions?: readonly GitHubProjectV2SingleSelectFieldOptionInput[];
  readonly multiSelectOptions?: readonly GitHubProjectV2SingleSelectFieldOptionInput[];
  readonly iterationConfiguration?: GitHubProjectV2IterationFieldConfigurationInput;
}

export interface GitHubProjectFieldIdentity {
  readonly fieldId: string;
}

export interface GitHubProjectFieldUpdateInput extends GitHubProjectFieldIdentity {
  readonly name?: string;
  readonly singleSelectOptions?: readonly GitHubProjectV2SingleSelectFieldOptionInput[];
  readonly multiSelectOptions?: readonly GitHubProjectV2SingleSelectFieldOptionInput[];
  readonly iterationConfiguration?: GitHubProjectV2IterationFieldConfigurationInput;
}

export interface GitHubProjectRepositoryInput extends GitHubProjectNodeIdentity {
  readonly repositoryId: string;
}

export interface GitHubProjectCopyInput {
  readonly projectId: string;
  readonly ownerId: string;
  readonly title: string;
  readonly includeDraftIssues?: boolean;
}
