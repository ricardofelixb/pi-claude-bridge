import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CONFIG_DIR_NAME } from "@earendil-works/pi-coding-agent";
import { applyAccount, claudeAccountCommand, excludeFromGit, writeProjectAccount } from "../src/fork/account.js";
import { accountConfigDir } from "../src/fork/config.js";

async function withProject(fn) {
	const cwd = mkdtempSync(join(tmpdir(), "claude-bridge-account-"));
	try {
		return await fn(cwd, join(cwd, CONFIG_DIR_NAME, "claude-bridge.json"));
	} finally {
		rmSync(cwd, { recursive: true, force: true });
	}
}

describe("applyAccount", () => {
	it("restores the original CLAUDE_CONFIG_DIR for unset and explicit default accounts", (t) => {
		const original = process.env.CLAUDE_CONFIG_DIR;
		t.after(() => applyAccount(undefined));
		for (const account of [undefined, "default"]) {
			assert.equal(applyAccount("banx"), accountConfigDir("banx"));
			assert.equal(process.env.CLAUDE_CONFIG_DIR, accountConfigDir("banx"));
			assert.equal(applyAccount(account), original);
			assert.equal(process.env.CLAUDE_CONFIG_DIR, original);
		}
	});
});

describe("writeProjectAccount", () => {
	it("sets a named or default account without touching other settings", () => withProject((cwd, path) => {
		mkdirSync(join(cwd, CONFIG_DIR_NAME));
		writeFileSync(path, JSON.stringify({ provider: { plan: "max" }, askClaude: { enabled: false } }));
		writeProjectAccount(cwd, "banx");
		assert.deepEqual(JSON.parse(readFileSync(path, "utf-8")), { provider: { plan: "max", account: "banx" }, askClaude: { enabled: false } });
		writeProjectAccount(cwd, "default");
		assert.deepEqual(JSON.parse(readFileSync(path, "utf-8")), { provider: { plan: "max", account: "default" }, askClaude: { enabled: false } });
	}));

	it("leaves an unparseable config alone", () => withProject((cwd, path) => {
		mkdirSync(join(cwd, CONFIG_DIR_NAME));
		writeFileSync(path, "{ \"provider\": { \"plan\": \"max\", } }");
		assert.throws(() => writeProjectAccount(cwd, "banx"), /does not parse/);
		assert.equal(readFileSync(path, "utf-8"), "{ \"provider\": { \"plan\": \"max\", } }");
	}));
});

describe("/claude-account default", () => {
	it("changes only the account value in an account-only config", () => withProject(async (cwd, path) => {
		execFileSync("git", ["init", "-q"], { cwd });
		writeProjectAccount(cwd, "banx");
		const banx = readFileSync(path, "utf-8");
		await claudeAccountCommand.handler("default", {
			cwd,
			ui: {
				confirm: (_, message) => assert.fail(message),
				notify: (message) => assert.equal(message, "Claude account for this project: default (your own Claude Code login)"),
			},
			waitForIdle() {},
			reload() {},
		});
		assert.equal(readFileSync(path, "utf-8"), banx.replace('"banx"', '"default"'));
		assert.equal(execFileSync("git", ["status", "--porcelain"], { cwd, encoding: "utf-8" }), "");
		writeProjectAccount(cwd, "banx");
		assert.equal(readFileSync(path, "utf-8"), banx);
	}));
});

describe("excludeFromGit", () => {
	it("excludes the config once, locally", () => withProject((cwd, path) => {
		execFileSync("git", ["init", "-q"], { cwd });
		writeProjectAccount(cwd, "banx");
		excludeFromGit(cwd);
		excludeFromGit(cwd);
		const exclude = readFileSync(join(cwd, ".git", "info", "exclude"), "utf-8");
		assert.equal(exclude.split("\n").filter((line) => line === `/${CONFIG_DIR_NAME}/claude-bridge.json`).length, 1);
		assert.equal(execFileSync("git", ["status", "--porcelain"], { cwd, encoding: "utf-8" }), "");
	}));
});
