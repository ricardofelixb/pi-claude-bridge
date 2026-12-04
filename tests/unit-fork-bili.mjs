import assert from "node:assert/strict";
import { test } from "node:test";
import { biliChildEnv } from "../src/fork/bili.ts";

const proxy = "http://127.0.0.1:18787";
const sessionHeaders = {
	"x-bili-plugin": "pi",
	"x-bili-plugin-conversation": "pi-session-id",
};

test("leaves Claude Code routing unchanged without a proxy", () => {
	assert.deepEqual(biliChildEnv(sessionHeaders, {
		ANTHROPIC_BASE_URL: "https://gateway.example",
		ANTHROPIC_CUSTOM_HEADERS: "X-Gateway: enabled",
	}), {});
});

test("ignores a proxy URL that is not a loopback origin", () => {
	for (const url of ["https://proxy.example", "http://localhost.example:18787", `${proxy}/path`]) {
		assert.deepEqual(biliChildEnv(sessionHeaders, { BILLION_CONTEXT_PROXY: url }), {}, url);
	}
});

test("requires both plugin and conversation headers before routing", () => {
	const env = { BILLION_CONTEXT_PROXY: proxy };
	for (const headers of [undefined, {}, { "x-bili-plugin": "pi" }, { "x-bili-plugin-conversation": "pi-session-id" }]) {
		assert.deepEqual(biliChildEnv(headers, env), {});
	}
});

test("wraps the default Anthropic upstream with the pi session headers", () => {
	const actual = biliChildEnv(sessionHeaders, { BILLION_CONTEXT_PROXY: proxy });
	assert.deepEqual(actual, {
		ANTHROPIC_BASE_URL: `${proxy}/bili/https://api.anthropic.com`,
		ANTHROPIC_CUSTOM_HEADERS: "x-bili-plugin: pi\nx-bili-plugin-conversation: pi-session-id",
		_CLAUDE_CODE_ASSUME_FIRST_PARTY_BASE_URL: "1",
	});
});

test("wraps a custom upstream and appends only x-bili-* headers", () => {
	const actual = biliChildEnv({
		...sessionHeaders,
		"X-Bili-Plugin-Purpose": "chat",
		Authorization: "Bearer not-forwarded",
	}, {
		BILLION_CONTEXT_PROXY: "http://[::1]:18787/",
		ANTHROPIC_BASE_URL: "https://gateway.example/anthropic",
		ANTHROPIC_CUSTOM_HEADERS: "X-Gateway: enabled\nX-Client: claude-bridge",
	});
	assert.deepEqual(actual, {
		ANTHROPIC_BASE_URL: "http://[::1]:18787/bili/https://gateway.example/anthropic",
		ANTHROPIC_CUSTOM_HEADERS: [
			"X-Gateway: enabled",
			"X-Client: claude-bridge",
			"x-bili-plugin: pi",
			"x-bili-plugin-conversation: pi-session-id",
			"X-Bili-Plugin-Purpose: chat",
		].join("\n"),
		_CLAUDE_CODE_ASSUME_FIRST_PARTY_BASE_URL: "1",
	});
});
