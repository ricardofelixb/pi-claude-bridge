import { it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { activateWithMockPi } from "./lib/mock-pi.mjs";
import { __test } from "../src/index.js";
import { QueryContext } from "../src/query-state.js";

it("shows early plan warnings by default and hides only those warnings when disabled", async () => {
	const configPath = join(process.env.PI_CODING_AGENT_DIR, "claude-bridge.json");
	const model = {
		api: "anthropic-messages", provider: "anthropic", id: "claude-haiku-4-5",
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	};
	async function* events() {
		yield { type: "rate_limit_event", rate_limit_info: { status: "allowed_warning", rateLimitType: "seven_day", utilization: 0.8, surpassedThreshold: 0.75 } };
		yield { type: "rate_limit_event", rate_limit_info: { status: "rejected", resetsAt: 1791580200, rateLimitType: "five_hour" } };
	}
	async function noticesWith(provider) {
		writeFileSync(configPath, JSON.stringify({ provider }));
		activateWithMockPi();
		__test.resetRateLimitWarn();
		const notices = [];
		__test.setPiUI({ notify: (message) => notices.push(message) });
		await __test.consumeQuery(events(), new Map(), model, () => false, new QueryContext());
		return notices;
	}
	mkdirSync(process.env.PI_CODING_AGENT_DIR, { recursive: true });
	try {
		const byDefault = await noticesWith({});
		assert.equal(byDefault.length, 2, byDefault.join("\n"));
		assert.equal(byDefault[0], "Claude rate limit warning: 80% used (seven_day)");
		assert.match(byDefault[1], /rate limit reached/);

		const off = await noticesWith({ rateLimitWarnings: false });
		assert.equal(off.length, 1, off.join("\n"));
		assert.match(off[0], /rate limit reached/);
	} finally {
		__test.setPiUI(null);
		__test.resetRateLimitWarn();
		rmSync(configPath, { force: true });
		activateWithMockPi();
	}
});
