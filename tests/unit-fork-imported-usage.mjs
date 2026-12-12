import { it } from "node:test";
import assert from "node:assert/strict";
import { openSession } from "cc-session-io";
import { __test } from "../src/index.js";

const cwd = process.env.HOME; // tests/lib/setup.mjs gives this file an isolated HOME.
const user = (content) => ({ role: "user", content, timestamp: 1 });
const assistant = (content, usage) => ({ role: "assistant", content, usage, provider: "claude-bridge", timestamp: 1 });
const say = (text, usage) => assistant([{ type: "text", text }], usage);
const sync = (history, id) => __test.syncSharedSession([...history, user("next")], cwd, new Map(), "sonnet", id, undefined, "");
const transcript = (sessionId) => openSession({ sessionId, projectPath: cwd }).messages;

it("writes pi usage on the corresponding rebuilt reply, not on repair records", () => {
	const { targetSessionId } = sync([
		user("read this"),
		assistant([{ type: "toolCall", id: "toolu_missing", name: "read", arguments: {} }], { input: 17, output: 23, cacheRead: 52000, cacheWrite: 1000 }),
		assistant([], { input: 999, output: 0, cacheRead: 0, cacheWrite: 0 }),
		say("read failed", { input: 0, output: 11, cacheRead: 53000, cacheWrite: 0 }),
		user("what now?"),
		say("no usage saved"),
	], "rebuild-usage");
	const [, call, repair, reply, , noUsage] = transcript(targetSessionId);
	assert.deepEqual(call.message.usage, { input_tokens: 17, output_tokens: 23, cache_read_input_tokens: 52000, cache_creation_input_tokens: 1000 });
	assert.equal(repair.message.content[0].content, "[no tool result recorded]");
	assert.equal(repair.message.usage, undefined, "synthetic tool results carry no usage");
	assert.deepEqual(reply.message.usage, { input_tokens: 0, output_tokens: 11, cache_read_input_tokens: 53000, cache_creation_input_tokens: 0 });
	assert.deepEqual(noUsage.message.usage, { input_tokens: 0, output_tokens: 0 });
});

it("preserves the kept prefix usage and writes the rewritten suffix usage", (t) => {
	const id = "prefix-usage";
	t.after(() => __test.resetSharedSession(id));
	const usage = { input: 10, output: 20, cacheRead: 30, cacheWrite: 40 };
	const history = [user("first prompt"), say("kept reply", usage), user("second prompt"), say("old reply", usage)];
	const seeded = sync(history, id);
	__test.setSharedSession(id, { ...seeded.recorded, ccSessionId: seeded.targetSessionId, cwd, model: "sonnet", promptDigest: "", dirtyTail: false });
	const kept = transcript(seeded.targetSessionId)[1];

	const rewritten = sync([history[0], say("kept reply", { ...usage, input: 99 }), history[2], say("new reply", { input: 0, output: 42, cacheRead: 0, cacheWrite: 54000 })], id);
	assert.notEqual(rewritten.targetSessionId, seeded.targetSessionId);
	const [, retained, , suffix] = transcript(rewritten.targetSessionId);
	assert.equal(retained.uuid, kept.uuid, "the prefix is copied, not re-imported");
	assert.deepEqual(retained.message.usage, kept.message.usage);
	assert.equal(suffix.parentUuid, transcript(seeded.targetSessionId)[2].uuid, "the suffix is linked to the old prompt");
	assert.deepEqual(suffix.message.content, [{ type: "text", text: "new reply" }]);
	assert.deepEqual(suffix.message.usage, { input_tokens: 0, output_tokens: 42, cache_read_input_tokens: 0, cache_creation_input_tokens: 54000 });
});
