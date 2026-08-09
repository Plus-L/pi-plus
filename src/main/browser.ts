import { ipcMain, webContents } from "electron";

/**
 * Browser surface main-side helpers. The <webview> itself lives in the
 * renderer; these IPC handlers bridge the things a webview element cannot do
 * from the renderer: capturing its page and toggling its DevTools.
 *
 * Element picking needs no main side: the renderer injects a self-contained
 * picker script via `webview.executeJavaScript`.
 */

export function registerBrowserIpc(): void {
	ipcMain.handle("browser:capture", async (_e, wcId: number) => {
		const wc = webContents.fromId(wcId);
		if (!wc || wc.isDestroyed()) {
			return { ok: false as const, error: "webview not ready" };
		}
		try {
			const image = await wc.capturePage();
			return { ok: true as const, dataUrl: image.toDataURL() };
		} catch (e) {
			return {
				ok: false as const,
				error: e instanceof Error ? e.message : String(e),
			};
		}
	});

	ipcMain.handle("browser:devtools", (_e, wcId: number) => {
		const wc = webContents.fromId(wcId);
		if (!wc || wc.isDestroyed()) {
			return { ok: false as const, error: "webview not ready" };
		}
		wc.openDevTools({ mode: "detach" });
		return { ok: true as const };
	});
}
