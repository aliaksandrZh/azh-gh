export type GitHubApiRecord = Record<string, unknown>;

export interface GitHubNotificationThread extends GitHubApiRecord {
  readonly id: string;
  readonly unread: boolean;
  readonly reason: string;
  readonly updated_at: string;
  readonly last_read_at?: string | null;
  readonly subject: GitHubApiRecord;
  readonly repository: GitHubApiRecord;
}

export interface GitHubNotificationSubscription extends GitHubApiRecord {
  readonly subscribed: boolean;
  readonly ignored: boolean;
  readonly reason?: string | null;
  readonly created_at?: string;
  readonly url?: string;
  readonly thread_url?: string;
}

export interface GitHubRepository extends GitHubApiRecord {
  readonly id: number;
  readonly name: string;
  readonly full_name: string;
  readonly private: boolean;
  readonly html_url: string;
  readonly default_branch?: string;
}

export interface GitHubBranch extends GitHubApiRecord {
  readonly name: string;
  readonly commit: {
    readonly sha: string;
    readonly url?: string;
  };
  readonly protected: boolean;
}

export interface GitHubIssue extends GitHubApiRecord {
  readonly id: number;
  readonly number: number;
  readonly title: string;
  readonly state: "open" | "closed";
  readonly html_url: string;
  readonly body?: string | null;
}

export interface GitHubIssueComment extends GitHubApiRecord {
  readonly id: number;
  readonly body: string;
  readonly html_url: string;
}

export interface GitHubPullRequest extends GitHubIssue {
  readonly draft: boolean;
  readonly head: GitHubApiRecord;
  readonly base: GitHubApiRecord;
  readonly merged?: boolean;
  readonly mergeable?: boolean | null;
}

export interface GitHubPullRequestFile extends GitHubApiRecord {
  readonly filename: string;
  readonly status: string;
  readonly additions: number;
  readonly deletions: number;
  readonly changes: number;
  readonly patch?: string;
}

export interface GitHubPullRequestReview extends GitHubApiRecord {
  readonly id: number;
  readonly state: string;
  readonly body: string;
  readonly html_url: string;
}

export interface GitHubReviewComment extends GitHubApiRecord {
  readonly id: number;
  readonly node_id?: string;
  readonly body: string;
  readonly path: string;
  readonly html_url: string;
  readonly line?: number | null;
  readonly side?: "LEFT" | "RIGHT";
  readonly commit_id?: string;
}

export interface GitHubReviewThreadComment extends GitHubApiRecord {
  readonly id: string;
  readonly databaseId: number | null;
  readonly body: string;
  readonly path: string;
  readonly line?: number | null;
  readonly side?: "LEFT" | "RIGHT";
  readonly url: string;
}

export interface GitHubReviewThread extends GitHubApiRecord {
  readonly id: string;
  readonly isResolved: boolean;
  readonly isOutdated: boolean;
  readonly path: string;
  readonly line?: number | null;
  readonly startLine?: number | null;
  readonly comments: {
    readonly nodes: readonly GitHubReviewThreadComment[];
  };
}

export interface GitHubActionWorkflow extends GitHubApiRecord {
  readonly id: number;
  readonly name: string;
  readonly path: string;
  readonly state: string;
  readonly html_url: string;
}

export interface GitHubWorkflowRun extends GitHubApiRecord {
  readonly id: number;
  readonly run_number: number;
  readonly status: string;
  readonly conclusion: string | null;
  readonly html_url: string;
  readonly workflow_id: number;
}

export interface GitHubWorkflowJob extends GitHubApiRecord {
  readonly id: number;
  readonly name: string;
  readonly status: string;
  readonly conclusion: string | null;
  readonly html_url: string;
}

export interface GitHubWorkflowArtifact extends GitHubApiRecord {
  readonly id: number;
  readonly name: string;
  readonly expired: boolean;
  readonly size_in_bytes: number;
  readonly archive_download_url: string;
}

export interface GitHubRuleset extends GitHubApiRecord {
  readonly id: number;
  readonly name: string;
  readonly target: string;
  readonly source: string;
  readonly enforcement: "active" | "evaluate" | "disabled";
  readonly rules?: readonly GitHubApiRecord[];
  readonly conditions?: GitHubApiRecord;
  readonly bypass_actors?: readonly GitHubApiRecord[];
}

export interface GitHubGist extends GitHubApiRecord {
  readonly id: string;
  readonly description: string | null;
  readonly public: boolean;
  readonly html_url: string;
  readonly files: Readonly<Record<string, GitHubApiRecord>>;
}

export interface GitHubGistComment extends GitHubApiRecord {
  readonly id: number;
  readonly body: string;
  readonly created_at: string;
  readonly updated_at: string;
  readonly html_url?: string;
  readonly url: string;
}

export interface GitHubRelease extends GitHubApiRecord {
  readonly id: number;
  readonly tag_name: string;
  readonly name: string | null;
  readonly draft: boolean;
  readonly prerelease: boolean;
  readonly html_url: string;
  readonly upload_url: string;
}

export interface GitHubReleaseAsset extends GitHubApiRecord {
  readonly id: number;
  readonly name: string;
  readonly size: number;
  readonly content_type: string;
  readonly browser_download_url: string;
}

export interface GitHubDiscussionCategory extends GitHubApiRecord {
  readonly id: string;
  readonly name: string;
  readonly emoji: string;
  readonly description: string;
  readonly isAnswerable: boolean;
}

export interface GitHubDiscussion extends GitHubApiRecord {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly body: string;
  readonly url: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly isAnswered: boolean;
  readonly category: GitHubDiscussionCategory;
}

export interface GitHubDiscussionComment extends GitHubApiRecord {
  readonly id: string;
  readonly body: string;
  readonly url: string;
  readonly createdAt: string;
  readonly author?: { readonly login: string } | null;
}

export interface GitHubProjectV2 extends GitHubApiRecord {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly shortDescription?: string | null;
  readonly url: string;
  readonly closed: boolean;
  readonly public: boolean;
}

export interface GitHubProjectV2Field extends GitHubApiRecord {
  readonly id: string;
  readonly name: string;
  readonly dataType?: string;
}

export interface GitHubProjectV2Item extends GitHubApiRecord {
  readonly id: string;
  readonly type: string;
  readonly content?: GitHubApiRecord | null;
}

export interface GitHubUser extends GitHubApiRecord {
  readonly id: number;
  readonly login: string;
  readonly type: string;
  readonly avatar_url?: string;
  readonly html_url: string;
}

export interface GitHubUserEmail extends GitHubApiRecord {
  readonly email: string;
  readonly primary: boolean;
  readonly verified: boolean;
  readonly visibility: "public" | "private" | null;
}

export interface GitHubNotificationThread extends GitHubApiRecord {
  readonly id: string;
  readonly unread: boolean;
  readonly reason: string;
  readonly updated_at: string;
  readonly last_read_at?: string | null;
  readonly subject: GitHubApiRecord;
  readonly repository: GitHubApiRecord;
}

export interface GitHubNotificationSubscription extends GitHubApiRecord {
  readonly subscribed: boolean;
  readonly ignored: boolean;
  readonly reason?: string | null;
  readonly created_at?: string;
  readonly url?: string;
  readonly thread_url?: string;
}

export interface GitHubOrganizationInvitation extends GitHubApiRecord {
  readonly id: number;
  readonly role: "admin" | "direct_member" | "billing_manager" | "hiring_manager";
  readonly email?: string | null;
  readonly login?: string | null;
}

export interface GitHubOrganizationMembership extends GitHubApiRecord {
  readonly state: "active" | "pending";
  readonly role: "admin" | "member";
  readonly url: string;
}

export interface GitHubOrganization extends GitHubApiRecord {
  readonly id: number;
  readonly login: string;
  readonly description?: string | null;
  readonly name?: string | null;
  readonly html_url: string;
  readonly avatar_url?: string;
}

export interface GitHubTeam extends GitHubApiRecord {
  readonly id: number;
  readonly node_id: string;
  readonly name: string;
  readonly slug: string;
  readonly description?: string | null;
  readonly privacy: string;
  readonly html_url: string;
  readonly organization?: GitHubOrganization;
}

export interface GitHubSshKey extends GitHubApiRecord {
  readonly id: number;
  readonly key: string;
  readonly title: string;
  readonly created_at: string;
  readonly url: string;
}

export interface GitHubGpgKey extends GitHubApiRecord {
  readonly id: number;
  readonly key_id: string;
  readonly raw_key: string;
  readonly emails: readonly { readonly email: string; readonly verified: boolean }[];
  readonly subkeys: readonly GitHubApiRecord[];
}

export interface GitHubActionsSecret extends GitHubApiRecord {
  readonly name: string;
  readonly created_at: string;
  readonly updated_at: string;
  readonly visibility?: "all" | "private" | "selected";
  readonly selected_repositories_url?: string;
}

export interface GitHubActionsSecretList extends GitHubApiRecord {
  readonly total_count: number;
  readonly secrets: readonly GitHubActionsSecret[];
}

export interface GitHubActionsSecretPublicKey extends GitHubApiRecord {
  readonly key_id: string;
  readonly key: string;
}

export interface GitHubActionsSecretRepositoryList extends GitHubApiRecord {
  readonly total_count: number;
  readonly repositories: readonly GitHubRepository[];
}

export interface GitHubActionsVariable extends GitHubApiRecord {
  readonly name: string;
  readonly value?: string;
  readonly created_at?: string;
  readonly updated_at?: string;
}

export interface GitHubIssueLabel extends GitHubApiRecord {
  readonly id: number;
  readonly node_id: string;
  readonly name: string;
  readonly color: string;
  readonly description?: string | null;
  readonly default: boolean;
}

export interface GitHubMilestone extends GitHubApiRecord {
  readonly id: number;
  readonly number: number;
  readonly title: string;
  readonly state: "open" | "closed";
  readonly description?: string | null;
  readonly due_on?: string | null;
  readonly html_url: string;
}

export interface GitHubCodespaceMachine extends GitHubApiRecord {
  readonly name: string;
  readonly display_name: string;
  readonly operating_system: string;
  readonly storage_in_bytes: number;
  readonly memory_in_bytes: number;
  readonly cpus: number;
}

export interface GitHubCodespace extends GitHubApiRecord {
  readonly id: number;
  readonly name: string;
  readonly state: string;
  readonly repository: GitHubRepository;
  readonly machine?: GitHubCodespaceMachine;
  readonly web_url?: string;
  readonly created_at?: string;
  readonly updated_at?: string;
  readonly last_used_at?: string | null;
}

export interface GitHubCodespaceList extends GitHubApiRecord {
  readonly total_count: number;
  readonly codespaces: readonly GitHubCodespace[];
}

export interface GitHubCodespaceMachineList extends GitHubApiRecord {
  readonly total_count: number;
  readonly machines: readonly GitHubCodespaceMachine[];
}

export interface GitHubCodespaceDevcontainer extends GitHubApiRecord {
  readonly path: string;
  readonly name?: string;
  readonly display_name?: string;
}

export interface GitHubCodespaceDevcontainerList extends GitHubApiRecord {
  readonly total_count: number;
  readonly devcontainers: readonly GitHubCodespaceDevcontainer[];
}

export interface GitHubCodespaceDefaultAttributes extends GitHubApiRecord {
  readonly defaults: Readonly<{
    location?: string;
    devcontainer_path?: string;
  }>;
}

export interface GitHubCodespacePermissionCheck extends GitHubApiRecord {
  readonly accepted: boolean;
}

export interface GitHubCodespaceExport extends GitHubApiRecord {
  readonly id: string;
  readonly state: string;
  readonly completed_at?: string | null;
  readonly branch?: string;
  readonly sha?: string;
  readonly export_url?: string;
}


export interface GitHubWebhookConfig extends GitHubApiRecord {
  readonly url: string;
  readonly content_type?: "json" | "form" | string;
  readonly insecure_ssl?: "0" | "1" | string;
  readonly secret?: string;
  readonly username?: string;
}

export interface GitHubWebhook extends GitHubApiRecord {
  readonly id: number;
  readonly name: "web" | string;
  readonly active: boolean;
  readonly events: readonly string[];
  readonly config: GitHubWebhookConfig;
  readonly type?: "Repository" | "Organization" | string;
  readonly url: string;
  readonly test_url?: string;
  readonly ping_url?: string;
  readonly deliveries_url?: string;
  readonly created_at?: string;
  readonly updated_at?: string;
  readonly last_response?: {
    readonly code?: number | null;
    readonly status?: string | null;
    readonly message?: string | null;
  } | null;
}

export interface GitHubWebhookDelivery extends GitHubApiRecord {
  readonly id: number;
  readonly guid: string;
  readonly delivered_at: string;
  readonly redelivery: boolean;
  readonly duration: number;
  readonly status?: string;
  readonly status_code?: number;
  readonly event: string;
  readonly action?: string;
  readonly installation_id?: number;
  readonly repository_id?: number;
  readonly throttled_at?: string | null;
  readonly url?: string;
  readonly request?: {
    readonly headers: Readonly<Record<string, string>>;
    readonly payload: unknown;
  };
  readonly response?: {
    readonly headers: Readonly<Record<string, string>>;
    readonly payload: unknown;
  };
}


export interface GitHubDeployment extends GitHubApiRecord {
  readonly id: number;
  readonly sha: string;
  readonly ref: string;
  readonly task: string;
  readonly payload?: Readonly<Record<string, unknown>> | string | null;
  readonly original_environment?: string;
  readonly environment: string;
  readonly description?: string | null;
  readonly creator?: GitHubApiRecord;
  readonly created_at: string;
  readonly updated_at: string;
  readonly statuses_url: string;
  readonly repository_url: string;
  readonly transient_environment: boolean;
  readonly production_environment: boolean;
}

export interface GitHubDeploymentStatus extends GitHubApiRecord {
  readonly id: number;
  readonly state:
    | "error"
    | "failure"
    | "inactive"
    | "in_progress"
    | "queued"
    | "pending"
    | "success";
  readonly creator?: GitHubApiRecord;
  readonly description?: string | null;
  readonly environment?: string;
  readonly target_url?: string | null;
  readonly log_url?: string | null;
  readonly environment_url?: string | null;
  readonly created_at: string;
  readonly updated_at: string;
  readonly deployment_url: string;
  readonly repository_url: string;
}


export interface GitHubDeploymentEnvironment extends GitHubApiRecord {
  readonly id: number;
  readonly name: string;
  readonly url: string;
  readonly html_url: string;
  readonly created_at: string;
  readonly updated_at: string;
  readonly protection_rules?: readonly GitHubApiRecord[];
  readonly deployment_branch_policy?: {
    readonly protected_branches: boolean;
    readonly custom_branch_policies: boolean;
  } | null;
}

export interface GitHubDeploymentEnvironmentList extends GitHubApiRecord {
  readonly total_count: number;
  readonly environments: readonly GitHubDeploymentEnvironment[];
}

export interface GitHubDeploymentBranchPolicy extends GitHubApiRecord {
  readonly id: number;
  readonly name: string;
  readonly type?: "branch" | "tag";
}

export interface GitHubDeploymentBranchPolicyList extends GitHubApiRecord {
  readonly total_count: number;
  readonly branch_policies: readonly GitHubDeploymentBranchPolicy[];
}


export interface GitHubCheckAnnotation extends GitHubApiRecord {
  readonly path: string;
  readonly start_line: number;
  readonly end_line: number;
  readonly start_column?: number;
  readonly end_column?: number;
  readonly annotation_level: "notice" | "warning" | "failure";
  readonly message: string;
  readonly title?: string;
  readonly raw_details?: string;
}

export interface GitHubCheckRunOutput extends GitHubApiRecord {
  readonly title: string;
  readonly summary: string;
  readonly text?: string;
  readonly annotations?: readonly GitHubCheckAnnotation[];
  readonly images?: readonly {
    readonly alt: string;
    readonly image_url: string;
    readonly caption?: string;
  }[];
}

export interface GitHubCheckRun extends GitHubApiRecord {
  readonly id: number;
  readonly name: string;
  readonly head_sha: string;
  readonly status: "queued" | "in_progress" | "completed" | "waiting" | "requested" | "pending";
  readonly conclusion?:
    | "action_required"
    | "cancelled"
    | "failure"
    | "neutral"
    | "success"
    | "skipped"
    | "stale"
    | "timed_out"
    | "startup_failure"
    | null;
  readonly details_url?: string | null;
  readonly external_id?: string | null;
  readonly started_at?: string | null;
  readonly completed_at?: string | null;
  readonly html_url?: string;
  readonly check_suite?: GitHubApiRecord;
  readonly output?: GitHubCheckRunOutput;
}

export interface GitHubCheckRunList extends GitHubApiRecord {
  readonly total_count: number;
  readonly check_runs: readonly GitHubCheckRun[];
}

export interface GitHubCheckSuite extends GitHubApiRecord {
  readonly id: number;
  readonly head_sha: string;
  readonly status: "queued" | "in_progress" | "completed";
  readonly conclusion?: string | null;
  readonly before?: string;
  readonly after?: string;
  readonly app?: GitHubApiRecord | null;
  readonly latest_check_runs_count?: number;
  readonly check_runs_url?: string;
  readonly head_branch?: string | null;
  readonly head_commit?: GitHubApiRecord;
  readonly created_at?: string;
  readonly updated_at?: string;
}

export interface GitHubCheckSuiteList extends GitHubApiRecord {
  readonly total_count: number;
  readonly check_suites: readonly GitHubCheckSuite[];
}


export interface GitHubCommitStatus extends GitHubApiRecord {
  readonly id: number;
  readonly state: "error" | "failure" | "pending" | "success";
  readonly description?: string | null;
  readonly target_url?: string | null;
  readonly context: string;
  readonly created_at: string;
  readonly updated_at: string;
  readonly creator?: GitHubApiRecord;
  readonly url: string;
}

export interface GitHubCommitCombinedStatus extends GitHubApiRecord {
  readonly state: "error" | "failure" | "pending" | "success";
  readonly sha: string;
  readonly total_count: number;
  readonly statuses: readonly GitHubCommitStatus[];
  readonly commit_url: string;
  readonly url: string;
}


export interface GitHubPackage extends GitHubApiRecord {
  readonly id: number;
  readonly name: string;
  readonly package_type: "npm" | "maven" | "rubygems" | "docker" | "nuget" | "container";
  readonly owner?: GitHubApiRecord;
  readonly repository?: GitHubApiRecord | null;
  readonly version_count: number;
  readonly visibility: "public" | "private" | "internal";
  readonly url: string;
  readonly created_at: string;
  readonly updated_at: string;
  readonly html_url: string;
}

export interface GitHubPackageVersion extends GitHubApiRecord {
  readonly id: number;
  readonly name: string;
  readonly url: string;
  readonly package_html_url: string;
  readonly html_url: string;
  readonly created_at: string;
  readonly updated_at: string;
  readonly description?: string | null;
  readonly metadata?: GitHubApiRecord;
}


export interface GitHubAttestation extends GitHubApiRecord {
  readonly repository_id: number;
  readonly bundle_url: string;
  readonly initiator: string;
}

export interface GitHubAttestationList extends GitHubApiRecord {
  readonly attestations: readonly GitHubAttestation[];
}

export interface GitHubAttestationCreated extends GitHubApiRecord {
  readonly id: number;
}

export interface GitHubAttestationRepository extends GitHubApiRecord {
  readonly id: number;
  readonly name: string;
  readonly full_name?: string;
}

export interface GitHubSigstoreBundle extends GitHubApiRecord {
  readonly mediaType: string;
  readonly verificationMaterial: GitHubApiRecord;
  readonly dsseEnvelope: GitHubApiRecord;
}
