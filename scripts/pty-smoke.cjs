// Electron smoke test: confirm node-pty loads + spawns under Electron ABI.
const { app } = require("electron");
app.whenReady().then(() => {
	try {
		const pty = require("node-pty");
		const p = pty.spawn(process.env.ComSpec || "cmd.exe", [], {
			cols: 80,
			rows: 24,
			cwd: process.cwd(),
		});
		let got = false;
		p.onData((d) => {
			if (!got) {
				got = true;
				console.log("[pty-smoke] DATA:", JSON.stringify(d.slice(0, 30)));
				console.log("[pty-smoke] OK: node-pty spawned under Electron");
				p.kill();
				app.exit(0);
			}
		});
		p.write("echo smoke-ok\r");
		setTimeout(() => {
			console.log("[pty-smoke] TIMEOUT (no data)");
			app.exit(1);
		}, 4000);
	} catch (e) {
		console.error("[pty-smoke] FAIL:", e && e.message);
		app.exit(1);
	}
});
