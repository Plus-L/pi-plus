/**
 * Pure disable-reason logic for the header GitActionsControl — dependency
 * free so it runs under node --experimental-strip-types. Mirrors t3code's
 * GitActionsControl.getMenuActionDisabledReason, pared to pi-plus's IPC.
 */
export interface GitInfo {
	ok: boolean;
	isRepo: boolean;
	branch: string | null;
	upstream: string | null;
	ahead: number;
	changes: number;
	hasRemote: boolean;
	error?: string;
}

export type DisabledReason = string | null;

export function canCommit(info: GitInfo): DisabledReason {
	if (!info.isRepo) return "Not a git repository";
	if (info.changes === 0) return "No changes to commit";
	return null;
}

export function canPush(info: GitInfo): DisabledReason {
	if (!info.isRepo) return "Not a git repository";
	if (info.changes > 0) return "Commit or stash changes before pushing";
	if (!info.upstream && !info.hasRemote) return "No upstream branch or remote";
	if (info.upstream && info.ahead === 0) return "Nothing to push";
	return null;
}

export function canOpenPr(info: GitInfo, ghOk: boolean): DisabledReason {
	if (!info.isRepo) return "Not a git repository";
	if (info.changes > 0) return "Commit changes before creating a PR";
	if (!info.upstream) return "Push the branch first";
	if (info.ahead === 0) return "No new commits to include in the PR";
	if (!ghOk) return "gh CLI is not available";
	return null;
}
