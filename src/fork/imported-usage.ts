import type { Message as PiMessage } from "@earendil-works/pi-ai";
import type { AssistantRecord, Session } from "cc-session-io";
import type { SdkUsage } from "../usage.js";

/** Claude Code uses saved usage to estimate context on resume. cc-session-io
 * writes zeros and exposes no usage option; its records getter shares the
 * pending objects that both transcript writers serialize. */
export function restoreImportedUsage(
	session: Session,
	messages: readonly PiMessage[],
	writes: readonly { uuid: string; sources: readonly number[] }[],
): void {
	const sourcesByUuid = new Map(writes.map(({ uuid, sources }) => [uuid, sources[0]]));
	for (const record of session.records) {
		// Repair only synthesizes user records. Each emitted assistant has one pi source.
		if (record.type !== "assistant") continue;
		const assistant = record as AssistantRecord;
		const source = sourcesByUuid.get(assistant.uuid);
		if (source === undefined) continue;
		const pi = messages[source];
		if (pi.role !== "assistant" || !pi.usage) continue;
		const usage = {
			input_tokens: pi.usage.input ?? 0,
			output_tokens: pi.usage.output ?? 0,
			cache_read_input_tokens: pi.usage.cacheRead ?? 0,
			cache_creation_input_tokens: pi.usage.cacheWrite ?? 0,
		} satisfies SdkUsage;
		assistant.message.usage = usage;
	}
}
