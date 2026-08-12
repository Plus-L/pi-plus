/**
 * Runnable check for git action disable logic (src/renderer/src/gitActionsLogic.ts).
 * Run with: npm run test:git-actions
 */
import assert from "node:assert/strict";
import {
	canCommit,
	canPush,
	canOpenPr,
	type GitInfo,
} from "../src/renderer/src/gitActionsLogic.ts";

function info(partial: Partial<GitInfo>): GitInfo {
	return {
		ok: true,
		isRepo: true,
		branch: "main",
		upstream: null,
		ahead: 0,
		changes: 0,
		hasRemote: false,
		...partial,
	};
}

function run(): void {
	// Commit: disabled outside a repo or with a clean worktree.
	assert.equal(canCommit(info({ isRepo: false })), "Not a git repository");
	assert.equal(canCommit(info({ changes: 0 })), "No changes to commit");
	assert.equal(canCommit(info({ changes: 3 })), null);

	// Push: blocked by dirty worktree, missing upstream+remote, or nothing ahead.
	assert.equal(
		canPush(info({ changes: 1 })),
		"Commit or stash changes before pushing",
	);
	assert.equal(
		canPush(info({ changes: 0, upstream: null, hasRemote: false })),
		"No upstream branch or remote",
	);
	assert.equal(
		canPush(info({ changes: 0, upstream: "origin/main", ahead: 0 })),
		"Nothing to push",
	);
	assert.equal(
		canPush(info({ changes: 0, upstream: "origin/main", ahead: 2 })),
		null,
	);
	assert.equal(
		canPush(info({ changes: 0, upstream: null, hasRemote: true })),
		null,
	);

	// Open PR: needs gh + upstream + something to include.
	assert.equal(
		canOpenPr(info({ changes: 1 }), true),
		"Commit changes before creating a PR",
	);
	assert.equal(
		canOpenPr(info({ changes: 0, upstream: null }), true),
		"Push the branch first",
	);
	assert.equal(
		canOpenPr(info({ changes: 0, upstream: "origin/main", ahead: 0 }), true),
		"No new commits to include in the PR",
	);
	assert.equal(
		canOpenPr(info({ changes: 0, upstream: "origin/main", ahead: 1 }), false),
		"gh CLI is not available",
	);
	assert.equal(
		canOpenPr(info({ changes: 0, upstream: "origin/main", ahead: 1 }), true),
		null,
	);

	console.log("✓ git action disable logic: commit/push/pr gates correct");
}

run();
