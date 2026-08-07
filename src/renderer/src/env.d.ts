import type { JsonAgentSessionEvent } from "@earendil-works/pi-coding-agent";

/** Matches the api object exposed in src/preload/index.ts. */
export interface PiDockApi {
  start: (cwd: string) => Promise<unknown>;
  prompt: (message: string) => Promise<unknown>;
  steer: (message: string) => Promise<unknown>;
  followUp: (message: string) => Promise<unknown>;
  abort: () => Promise<unknown>;
  newSession: () => Promise<unknown>;
  getState: () => Promise<unknown>;
  getMessages: () => Promise<unknown>;
  listSessions: () => Promise<Array<{ path: string; name: string; updatedAt: number }>>;
  switchSession: (sessionPath: string) => Promise<unknown>;
  onEvent: (listener: (event: JsonAgentSessionEvent) => void) => () => void;
}

declare global {
  interface Window {
    pi: PiDockApi;
  }
}

export {};