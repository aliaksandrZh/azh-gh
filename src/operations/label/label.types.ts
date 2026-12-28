export interface GitHubLabelActor extends Record<string, unknown> {
  readonly login: string;
  readonly id: number;
  readonly node_id?: string;
  readonly avatar_url?: string;
  readonly html_url?: string;
}

export interface GitHubLabel extends Record<string, unknown> {
  readonly id: number;
  readonly node_id: string;
  readonly url: string;
  readonly name: string;
  readonly description: string | null;
  readonly color: string;
  readonly default: boolean;
  readonly archived_at?: string | null;
  readonly archived_by?: GitHubLabelActor | null;
}

export interface GitHubLabelIdentity {
  readonly owner: string;
  readonly repo: string;
  readonly name: string;
}

export interface GitHubLabelListInput {
  readonly owner: string;
  readonly repo: string;
  readonly per_page?: number;
  readonly page?: number;
}

export interface GitHubLabelCreateInput {
  readonly owner: string;
  readonly repo: string;
  readonly name: string;
  readonly color: string;
  readonly description?: string;
}

export interface GitHubLabelUpdateInput extends GitHubLabelIdentity {
  readonly newName?: string;
  readonly color?: string;
  readonly description?: string;
}
