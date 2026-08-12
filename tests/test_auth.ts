/**
 * Self-check: the `pi auth check` contract we parse in src/main/index.ts.
 *
 * pi exit code: 0 when the check itself succeeded (ready), else non-zero —
 * but it ALWAYS prints JSON on stdout. The main handler must parse that JSON
 * regardless of the exit code, otherwise not_ready/invalid providers are lost.
 * This reproduces the parse rule and validates it against the real CLI.
 * Run with: npm run test:auth
 */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Same resolution as src/main/index.ts: package root -> dist/cli.js.
const cliPath = join(
	dirname(
		dirname(
			fileURLToPath(import.meta.resolve("@earendil-works/pi-coding-agent")),
		),
	),
	"dist/cli.js",
);

// The exact rule in main/index.ts's pi:authCheck handler.
function parseAuth(stdout: string): {
	ok: boolean;
	status?: string;
	error?: string;
} {
	try {
		const parsed = JSON.parse(stdout) as { status?: string };
		return { ok: true, status: parsed.status ?? "invalid" };
	} catch {
		return { ok: false, error: "unparseable output" };
	}
}

function run() {
	// no arg — just validate the password parse against known shapes.
	assert.deepEqual(parseAuth('{"status":"ready","provider":"deepseek"}'), {
		ok: true,
		status: "ready",
	});
	assert.deepEqual(
		parseAuth('{"status":"not_ready","reason":"credentials_not_configured"}'),
		{ ok: true, status: "not_ready" },
	);
	assert.deepEqual(parseAuth("not json at all"), {
		ok: false,
		error: "unparseable output",
	});
	console.log("✓ auth check parse: ready/not_ready/unparseable map correctly");

	return new Promise<void>((res, rej) => {
		execFile(
			process.execPath,
			[cliPath, "auth", "check", "--provider", "deepseek", "--json"],
			{ timeout: 20_000 },
			(_err, stdout) => {
				try {
					const parsed = JSON.parse(stdout) as { status?: string };
					assert.ok(parsed.status, "real CLI must report a status");
					console.log(
						`✓ real pi auth check --provider deepseek → status=${parsed.status}`,
					);
					res();
				} catch (e) {
					rej(e);
				}
			},
		);
	});
}

void run().catch((e) => {
	console.error(e);
	process.exit(1);
});
