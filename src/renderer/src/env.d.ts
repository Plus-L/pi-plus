import type { JsonAgentSessionEvent } from "@earendil-works/pi-coding-agent";

/** Matches the api object exposed in src/preload/index.ts. */
export interface PiDockApi {
  start: (cwd: string) => Promise<unknown>;
  getHomeDir: () => Promise<string>;
  prompt: (message: string) => Promise<unknown>;
  steer: (message: string) => Promise<unknown>;
  followUp: (message: string) => Promise<unknown>;
  abort: () => Promise<unknown>;
  newSession: () => Promise<unknown>;
  getState: () => Promise<unknown>;
  getMessages: () => Promise<unknown>;
  listSessions: () => Promise<Array<{ path: string; name: string; updatedAt: number }>>;
  switchSession: (sessionPath: string) => Promise<unknown>;
  getAvailableModels: () => Promise<Array<{ provider: string; id: string; contextWindow: number }>>;
  setModel: (provider: string, modelId: string) => Promise<unknown>;
  readFile: (path: string) => Promise<{ ok: true; content: string } | { ok: false; error: string }>;
  onEvent: (listener: (event: JsonAgentSessionEvent) => void) => () => void;
}

declare global {
  interface Window {
    pi: PiDockApi;
  }
}

export {};