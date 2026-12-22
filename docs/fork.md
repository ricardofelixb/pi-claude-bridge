# Fork inventory

Fork: `ricardofelixb/pi-claude-bridge`; upstream: `elidickinson/pi-claude-bridge`
(remote `upstream`). Fork code belongs in `src/fork/`; tests use `unit-fork-*.mjs`
so upstream's `test:unit` glob runs them too. Do not install this worktree in pi.

## 1. Continue at a tool result: upstream-owned since `ca1fbfc`

- Kind: generally useful bug fix (#274). Upstream `ca1fbfc` fixed it its own way: it
  writes the prompt into the transcript and lets the bundled Claude Code resume it.
  That replaced the fork's resume-prompt env, sync-row override, 30s stdin fallback
  and output tracking (fork PR #6, `0e9ff15`); their fork tests went with them.
- Continuation note wording (fork PR #9), an upstream candidate: the
  `CONTINUE_AFTER_REWRITE_PROMPT` and `CONTINUE_AFTER_RESUME_PROMPT` constants
  in `src/fork/continuation.ts` tell Claude the turn goes on and to make its next
  tool call or give the final answer. `src/index.ts` imports the fork's constants
  from `./fork/index.js` instead of defining upstream's own.
- Upstream `215d6f1` (#306) now sets `--await-initialize` for inline resumes.
  It replaced the fork's `configureResumeArgs` hook and duplicate contract test.
  `tests/unit-fork-declarations.mjs` still checks that an ACP rewrite restores
  pi's tools and resumes behind the upstream initialize gate.
- Keep pi's tools when compaction drops the system message (fork PR #8):
  `src/fork/declarations.ts`. Hooks in `src/index.ts`: L23 import,
  L1849 `withRememberedDeclarations`, L1982 `warnIfToolless`, L2365
  `setActiveToolsProbe`, L2399/L2430 `setSnapshotSource`, L2426–L2428 the
  `context_with_system` handler calling `observeDeclaration`.
- Setting: none. Tests: `tests/unit-orphan-result-after-restart.mjs` (note wording
  after restart and after compaction), `tests/unit-fork-declarations.mjs`,
  and `tests/unit-rebuild-keeps-tools.mjs`. `diag/probe-haiku-continuation.mjs`
  compares the old note with the two fork notes live; `--no-tools` models an
  empty tool snapshot.

## 2. Per-project Claude account

- Kind: generally useful opt-in feature; upstream candidate after #274.
- Implementation: `src/fork/config.ts`, `src/fork/account.ts` (`applyAccount`).
- Hooks: `src/config.ts:11` imports `withProjectAccount, type AccountProvider`;
  `src/config.ts:17` intersects `Config.provider` with `AccountProvider`;
  `src/config.ts:73` accepts `loadConfig(cwd = process.cwd())`;
  `src/config.ts:83` returns
  `withProjectAccount({ askClaude: global.askClaude, provider }, cwd, tryParseJson)`
  after upstream's `systemPromptPreset` normalization.
  `src/index.ts:23` imports the shared fork barrel and `src/index.ts:2364`
  calls `registerAccount(pi, providerSettings)`.
- Setting: `provider.account`, global or project `.pi/claude-bridge.json`;
  project account overrides global account, no other project provider settings
  are trusted. Unset or `"default"` uses pi's original Claude Code login. A
  missing named login fails closed instead of falling back to another one.
- Fork tests: `tests/unit-fork-config.mjs`, `tests/unit-fork-account.mjs`.

## 3. /claude-account

- Kind: generally useful opt-in command; upstream candidate with account config.
- Implementation: `src/fork/account.ts`: switch/default, sign in via link and
  pasted code, confirm before creating a login, confirm sign out, reload. It runs
  the configured Claude Code, else upstream's `bundledClaudeExecutable` (`3f45145`,
  which replaced the fork's own lookup), else `claude` on PATH.
- Hook: same `src/index.ts` import and `registerAccount(pi, providerSettings)`
  registration as account activation; no inline account policy remains there.
- Setting: writes only project `provider.account`, storing `"default"` rather
  than deleting the setting. Local git exclude protects untracked config files.
  Never changes executable or billing settings from project config.
- Fork test: `tests/unit-fork-account.mjs`. `registerAccount` skips the command
  when pi has no `registerCommand`, so upstream tests' minimal pi mocks need no
  fork stub; the fork no longer edits upstream's tests to add one.

## 4. Shortened history (#77): upstream-owned implementation

- Kind: regression originally fixed by fork; replaced by upstream digest sync
  (`b151768`, `10e61df`). No duplicate fork implementation or production hook.
- Setting: none; edited/shortened pi history is imported into a fresh transcript.
- Fork regression: "imports a compressed history instead of starting with none"
  in `tests/unit-fork-session-sync.mjs` (moved from fork commit `d63fcbb`).
- Upstream candidate: none; already upstream. Keep the fork regression.

## 5. CI on branch pushes

- Kind: fork infrastructure preference, already isolated in
  `.github/workflows/fork-ci.yml`; upstream `ci.yml` is untouched.
- Hook: none. Trigger: `push`, excluding `main`, plus `workflow_dispatch`.
- Setting: workflow triggers only; runs `npm ci` and `npm run test:unit`.
- Test: run those exact commands locally; no Claude credentials/calls needed.
- Upstream candidate: no (fork's GitHub event behavior).

## 6. billion-context proxy routing

- Kind: opt-in integration; upstream candidate (billion-context #3429).
- Implementation: `src/fork/bili.ts`, re-exported by `src/fork/index.ts`.
- Hooks: `src/index.ts:23` imports `biliChildEnv`; `src/index.ts:2113–2116`
  calls it and applies the result after the per-request environment overrides.
- Setting: active only when `BILLION_CONTEXT_PROXY` is a loopback HTTP or HTTPS
  origin and pi stamps both `x-bili-plugin` and `x-bili-plugin-conversation`.
  The proxy tracks compression by pi's conversation ID. An explicitly configured
  cache trace proxy still takes precedence.
- Fork test: `tests/unit-fork-bili.mjs`.

## 7. Unreleased fork changelog

- Kind: fork release metadata. `CHANGELOG.md` keeps an `UNRELEASED` section for
  account and fork maintenance notes above upstream's released sections.
- Hook / setting: none. Test: inspect the header after each release merge.
- Upstream candidate: account feature note only if that feature is accepted.

## 8. Cut at Claude Code's own answer — upstream candidate (#272)

- Kind: generally useful bug fix; upstream issue #272. It edits upstream
  files and adds no `src/fork/` hook. When upstream fixes #272, take its fix
  and delete this entry.
- Bug: the model calls a pi tool and an unqualified `bash` in one message, Claude
  Code answers `bash` itself, and its answer, not pi's result, is what the chain
  continues from. A history rewrite (ACP `compress`) then cut at pi's result,
  which is off the primary chain, and `resolveCut` threw, failing the turn.
- Implementation: `onChainResult` in `src/session-transcript.ts` moves an
  off-chain tool-result boundary to the same group's on-chain result;
  `resolveRecordingCut` still rejects a cut that includes a later pi result.
  `syncSharedSession` in `src/index.ts:641–683` rebuilds from pi history if
  prefix reads or cuts throw. It keeps readable records for upstream's
  attachment replay, but does not try to parse a damaged transcript again.
- Upstream #311 (`af2fa7a`) replaced the fork's missing-anchor fallback and
  its duplicate test. Upstream now decides which anchors are usable before
  the fork resolves an off-chain result. #311 does not handle #272 or damaged
  committed lines, so those fork behaviors stay.
- Setting: none. Tests: `tests/unit-session-prefix.mjs` covers the native
  request, the later-result guard and the rebuild with malformed JSONL.

## 9. `provider.rateLimitWarnings`

- Kind: generally useful opt-in setting, added by fork PR #11. Edits upstream files only; no
  `src/fork/` module.
- Hooks: `src/config.ts:27–29` declares the property inside upstream's `Config.provider`;
  `consumeQuery` in `src/index.ts` guards the `piUI?.notify("Claude rate limit warning: …")`
  call with `providerSettings.rateLimitWarnings !== false`, after upstream updates the
  deduplication state for that quota window.
- Setting: `provider.rateLimitWarnings`, default true. `false` hides the "Claude rate limit
  warning: N% used" notices; the "rate limit reached" notice still shows.
- Test: `tests/unit-fork-rate-limit.mjs` covers the default and the `false` case.
- Upstream candidate: do not send ours. Upstream PR #296 proposes a top-level
  `planUsageWarnings` setting for the same notices. If it lands, take upstream's setting
  and remove the fork's setting, test and inventory entry.

## 10. Token usage in rebuilt transcripts

- Kind: generally useful bug fix; upstream candidate.
- Implementation: `src/fork/imported-usage.ts` copies pi's token counts to the new
  assistant records before either a full save or a prefix write. Claude Code uses
  those counts locally on resume instead of estimating the whole raw transcript.
- Hooks: `src/session-sync.ts` imports and calls `restoreImportedUsage` after
  writing the repaired history. No settings or API request changes.
- Fork test: `tests/unit-fork-imported-usage.mjs`.

## Quick checks

- `npm ci`
- `npm run typecheck`
- `npm run test:unit`

CI runs `npm run test:unit`. Scoped runs use
`node --import tsx --import ./tests/lib/setup.mjs --test tests/unit-fork-*.mjs`
plus the `tests/unit-*.mjs` suites for changed modules. Do **not** run `npm test`
here: it also runs paid Claude live/integration tests. No known flaky unit tests.

## Sync procedure

- Fetch both remotes and confirm origin/main is included before restructuring;
  this sync starts at `0e9ff15` (includes PR #6), not `1a08061`.
- Commit extractions before `git merge --no-ff upstream/main`. Keep upstream
  code in conflicts and reattach these hooks; rerere is enabled. Walk every
  entry's hook, setting and regression test after merging.
- Post-merge audit at upstream `d4d0d21` (0.13.4): #311 owns missing or hidden
  anchors. The fork still keeps both tool results in #272 and rebuilds if it
  cannot parse or cut the prefix. Upstream carries eligible context and rendered
  file attachments on rebuilds, and the fork still restores imported token usage.
  The continuation, declaration, account, proxy and warning hooks are unchanged.
- Post-merge audit at upstream `f4358a3`: `userSettings` and `disableAllHooks`
  affect Claude Code settings and hooks, not pi's early quota notices. The fork
  keeps its warning opt-out and project login. Upstream's sibling attachment
  fix runs inside `cutAt` after the fork resolves an off-chain tool result.
  Upstream's thinking-only tail fix drops the unusable reply before import;
  the fork still copies usage to the replies that are written.
- Post-merge audit at upstream `a9a9b3a` (0.13.3): `fe8dc15` tracks warnings by
  quota type and reset time. The fork still lets users hide early notices because
  upstream adds no opt-out. Upstream's thinking-only resume fix leaves the fork's separate
  off-chain cut fallback and continuation notes in place.
- Post-merge audit at upstream `09272e2`: #315 deduplicates rate limit and Extra Usage
  notices across queries. It does not add a setting to hide early notices, so the fork
  keeps that setting and moves its test out of upstream's suite. The other fork hooks
  and settings are unchanged.
- Post-merge audit at upstream `64679c7`: #306 replaced the fork's initialize
  gate and its contract test. The continuation notes and declaration hooks stay,
  as do entries 2–9. Upstream's thinking-only resume (#305) and per-block UUID
  lookup (#290) work alongside the fork's separate #272 cut and rebuild behavior.
- Post-merge audit at upstream `bc46bc8` (0.13.2): entries 1–5 and 7–8 keep their
  hooks, settings and tests; only `CHANGELOG.md` conflicted. Upstream's bundled-binary
  lookup (#287) replaced the fork's copy in `/claude-account`. Compaction summaries
  and upstream's new direct pi-ai calls (#268) take the isolated path, which skips
  the declaration hooks and uses the project account. Upstream's #297 checkpoint
  filtering sits beside entry 8's cut; #272 is still unfixed upstream.
- Post-merge audit at upstream `28c4125` (0.13.1): entries 1–5 and 7–8 keep their
  hooks, settings and tests. Upstream's #292 `session_start` change (`piUI` only from a
  context with a UI) conflicted with the `setSnapshotSource` hook; both are kept.
  Upstream's #275 rate-limit headers and #294 streamed tool arguments touch no fork
  code; #272 is still unfixed upstream. Fork changelog entries stay under `UNRELEASED`.
- Post-merge audit at upstream `ca1fbfc`: entry 1's #274 fix is now upstream's;
  the other entries at the time retain their hooks, as do the fork's continuation
  note, `--await-initialize` and declarations. Upstream's inline-prompt resume, alternate
  executable stdin path and reserved-marker handling are kept unchanged.
- Post-merge audit at upstream `5ea9bb8`: all six entries at the time retain their
  hooks, settings and tests; #77 remains upstream-owned. Upstream's whole-prompt
  forwarding, preset normalization, rejected-tool-call handling and Mythos model
  changes are retained. Neither fork module depends on deleted
  `src/prompt-capture.ts` or `src/agents-md.ts`.
- Deleted fork test `tests/unit-prompt-capture-turn-failure.mjs` imported
  `__capture` from `src/prompt-capture.ts`. Its capture-failure path no longer
  exists in 0.13.0, so the test was retired with the module, not reimplemented.
  `tests/unit-system-prompt-provider.mjs` covers the new forwarding behavior;
  `tests/unit-cc-rejected-tool-call.mjs` retains rejection/failure coverage.
