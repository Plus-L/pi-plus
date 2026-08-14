/**
 * Runnable check for session/project deletion guards
 * (src/main/sessionStore.ts). Run with: npm run test:session-delete
 */
import assert from "node:assert/strict";
import {
	mkdtempSync,
	mkdirSync,
	writeFileSync,
	existsSync,
	rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	projectDirForCwd,
	isProjectDir,
	isValidSessionPath,
	deleteSessionFile,
	deleteProjectDir,
	resolveSpawnCwd,
} from "../src/main/sessionStore.ts";

async function run() {
	// Build a fake sessions root: <root>/sessions/--proj-x--/a.jsonl
	const tmp = mkdtempSync(join(tmpdir(), "piplus-delete-"));
	const root = join(tmp, "sessions");
	const proj = projectDirForCwd("C:/My Project/sub", root);
	// pi encodes spaces inside cwd unchanged, slashes+colons -> '-'
	assert.equal(
		proj,
		join(root, "--C--My Project-sub--"),
		"cwd encoding must mirror pi's getDefaultSessionDirPath",
	);
	mkdirSync(proj, { recursive: true });
	const session = join(proj, "abc-1.jsonl");
	writeFileSync(session, "{}");

	// 1. Encoding + containment guards.
	assert.equal(isProjectDir(proj, root), true);
	assert.equal(
		isProjectDir(root, root),
		false,
		"root itself is not a project dir",
	);
	assert.equal(
		isProjectDir(join(root, "..", "sessions-escape"), root),
		false,
		"escaping dir is rejected",
	);
	assert.equal(isValidSessionPath(session, root), true);
	assert.equal(
		isValidSessionPath(join(root, "abc.jsonl"), root),
		false,
		"a session directly under root (no project dir) is rejected",
	);
	assert.equal(isValidSessionPath("../outside.jsonl", root), false);
	console.log("✓ containment guards: encoding + root escape rejected");

	// 1b. SAFETY INVARIANT: for ANY cwd (incl. adversarial ../ and drive
	// roots) projectDirForCwd always stays directly under sessionsRoot. pi's
	// encoding replaces every / \\ and : with '-', so traversal can't survive.
	for (const hostile of ["../..", "C:/", "/", "..", "a//b/bin"]) {
		const d = projectDirForCwd(hostile, root);
		assert.equal(
			isProjectDir(d, root),
			true,
			`adversarial cwd ${JSON.stringify(hostile)} must stay under root`,
		);
	}
	console.log(" ✓ safety invariant: any cwd maps inside sessionsRoot");

	// 2. deleteSessionFile removes only the file, and refuses outside paths.
	assert.equal((await deleteSessionFile(session, root)).ok, true);
	assert.equal(existsSync(session), false, "session file removed");
	const external = join(tmp, "outside.jsonl");
	writeFileSync(external, "{}");
	const refused = await deleteSessionFile(external, root);
	assert.equal(refused.ok, false, "external delete refused");
	assert.equal(existsSync(external), true, "external file untouched");
	console.log("✓ deleteSessionFile: removes file, refuses outside root");

	// 3. deleteProjectDir removes the whole dir for any cwd (its encoding keeps
	// it inside root for every input, verified in 1b). Remove an existing one.
	writeFileSync(session, "{}");
	assert.equal((await deleteProjectDir("C:/My Project/sub", root)).ok, true);
	assert.equal(existsSync(proj), false, "target project removed");
	// Deleting a dir that doesn't exist is a harmless no-op success.
	assert.equal((await deleteProjectDir("C:/never/created", root)).ok, true);
	console.log("✓ deleteProjectDir: removes dir, no-op for missing project");

	// 4. Deleting the real cwd's dir leaves unrelated projects intact.
	const other = join(root, "--C-other--");
	mkdirSync(other);
	writeFileSync(join(other, "x.jsonl"), "");
	await deleteProjectDir("C:/My Project/sub", root);
	assert.equal(existsSync(proj), false, "target project removed");
	assert.equal(existsSync(other), true, "sibling project untouched");
	console.log("✓ isolation: sibling projects untouched");

	// 5. resolveSpawnCwd: a stale/moved cwd falls back so spawn never ENOENTs.
	const good = join(tmp, "good");
	const prior = join(tmp, "prior");
	mkdirSync(good);
	mkdirSync(prior);
	const missing = join(tmp, "never-existed");
	assert.equal(resolveSpawnCwd(good, prior, tmp), good, "valid cwd kept");
	assert.equal(
		resolveSpawnCwd(missing, prior, tmp),
		prior,
		"stale cwd falls back to previous known-good",
	);
	assert.equal(
		resolveSpawnCwd(missing, missing, tmp),
		tmp,
		"no valid cwd/prior falls back to the final fallback",
	);
	console.log(
		" ✓ resolveSpawnCwd: stale/moved cwd cannot reach spawn (no ENOENT)",
	);

	rmSync(tmp, { recursive: true, force: true });
}

await run();
console.log("✓ all session-delete guards correct");
