import type { JsonAgentSessionEvent } from "@earendil-works/pi-coding-agent";

/**
 * Extract the assistant's final text from a promptAndWait event list.
 * message_end carries the authoritative cumulative message; text_delta
 * accumulation is the fallback when no message_end arrived (error path).
 * Pure + dependency-free so it runs under node --experimental-strip-types.
 */
export function extractAssistantText(
	events: readonly JsonAgentSessionEvent[],
): string | null {
	let fallback = "";
	for (const e of events) {
		if (e.type === "message_update") {
			const d = e.assistantMessageEvent;
			if (d.type === "text_delta") fallback += d.delta;
		} else if (e.type === "message_end") {
			const m = e.message;
			if (m?.role === "assistant") {
				const text = (m.content ?? [])
					.filter((c) => c.type === "text")
					.map((c) => (c as { text: string }).text)
					.join("\n");
				if (text.trim()) return text;
			}
		}
	}
	return fallback.trim() ? fallback : null;
}
