# WITFLAG CLI — CI correction checkpoint, 2026-12-27 16:10 UTC

Repository: ABDELHADI2024/witflag-code
Branch: main only.

## Exact incident and correction

- At 16:06, the check aggregation helper was first written through the GitHub Contents update API using replacement content rather than the full prior file. This accidentally replaced the existing `apps/cli/src/github.mjs` module with only the helper.
- Exact failing run: CLI workflow `52134967663`, Ubuntu job `161210280946`. The test log proves `test/github.test.mjs` failed at module import: `does not provide an export named 'githubCommentPullRequest'`. Aggregate TAP: 231 tests, 225 pass, 1 fail (the failing file-level test), 5 skipped.
- The type audit for helper SHA `27aedb1f1d4aca68a54f953ab1867c2cb96f2b5b` passed (`52134967619`), but that does not override the runtime test failure.
- Recovery: fetched the original complete `github.mjs` from commit `c46b6da24c72b7520cdef470a1ee60ee59557018`, verified main still pointed at `cb8063d99a3c06305bb3a2775a9de085cf6c5ba2`, then restored the complete client and appended the aggregation helper in one replacement.
- Recovery commit: `d863bbf93459f7aa94cc52c58edde5d852f3b28f`.
- Post-recovery branch read confirmed that exact SHA as main HEAD before this checkpoint commit.
- This incident is not hidden or counted as PASS.

## Current code and tests

- `github.mjs` contains the original repository status, PR list/view/comment operations, review/check readers, plus `githubSummarizeCommitChecks`.
- `apps/cli/test/github-check-summary.test.mjs` adds tests for success/neutral/skipped, queued/in-progress, failing/missing conclusions, empty input, and malformed input.
- Test commit: `63262f557549d1655215e5ec5fb25dae96a9cfe8`.
- Recovery commit: `d863bbf93459f7aa94cc52c58edde5d852f3b28f`.

## Exact CI status at checkpoint

- Failing pre-recovery CLI run `52134967663`: Ubuntu job `161210280946` FAILED because the client module had been replaced; Windows job and browser-live were still in progress at last read. Do not label this SHA green.
- Type audit `52134967619`: SUCCESS.
- CLI run `52134989095` for the test commit: QUEUED at last read; exact-SHA test result NOT TESTED.
- Type audit `52134989016` for the test commit: SUCCESS.
- Recovery SHA `d863bbf93459f7aa94cc52c58edde5d852f3b28f`: CLI run `52135109500` PENDING; type audit `52135109516` QUEUED. No PASS yet for the restored file plus helper tests.
- No in-progress workflow was cancelled.

## Governance / release

- Live branch endpoint still reports `protected=false`, required status checks enforcement `off`.
- Recovery commit metadata is unsigned (`verified=false`, reason `unsigned`).
- These remain P0 governance blockers; no permission bypass or settings mutation was performed.
- npm public lookup on 2026-12-27: `@witflag/cli@0.1.1`; source manifest is `0.1.2`, private. No release published.
- Stable V1.0 remains NO GO.

## Remaining

- Await exact recovery SHA CI and inspect all Windows/Linux/browser/type logs.
- If any test failure remains, fix it and rerun on main.
- PRO-04-H/I guarded merge/rules/permissions remain incomplete.
- PRO-06 sustained contention and corruption recovery NOT TESTED.
- PRO-07 SBOM, transitive license inventory, provenance/signature and clean-machine acceptance NOT TESTED.
- PRO-08 API/ACP NOT TESTED.
- PRO-01/02/03/05 traceability closure NOT TESTED.
- macOS deferred.


## Follow-up verification, 2026-12-27 17:06 UTC

- Re-read the live `main` branch: HEAD was `515e066253407293072587d7bf6caff52a8db223` before this write. The previous narrative report's claimed later commits were not present on the live branch; this checkpoint uses the actual branch state.
- Re-read the recovery workflows for exact SHA `d863bbf93459f7aa94cc52c58edde5d852f3b28f`: CLI run `52135109500` completed SUCCESS. Windows job `161211076152`, Ubuntu job `161211076502`, and browser-live job `161211076590` all completed SUCCESS. Both platform jobs passed CLI tests, doctor, terminal doctor, packaging, npm pack, global installation, version/help, workspace listing and archive checksum steps. Windows additionally passed npm shims, pseudoconsole first launch and DPAPI. Linux correctly skipped those three Windows-only checks.
- Type audit run `52135109516` completed SUCCESS.
- This confirms the restored GitHub client on SHA `d863bbf`; it does not validate any later unobserved commit.
- Public npm lookup on 2026-12-27 still reports `@witflag/cli@0.1.1`, published 9 days earlier. Source `apps/cli/package.json` on main is `0.1.2` and `private: true`; no publish attempted.
- Added one focused regression test: a check with status `in_progress` remains pending even if a premature/nonconforming payload includes conclusion `success`; duplicate check names remain separate entries rather than being silently collapsed.
- Governance remains P0: live branch endpoint reports `protected=false`, required status checks enforcement `off`; recovery commit metadata is unsigned. No admin setting or permission was changed.
- PRO-04-H/I, sustained PRO-06 contention/crash recovery, PRO-07 SBOM/licence/provenance/clean-machine acceptance, PRO-08 API/ACP, PRO-01/02/03/05 traceability, and macOS remain open or NOT TESTED.


## Follow-up implementation, 2026-12-27 18:06 UTC

- Live main HEAD before this documentation write: eddf947f8f2f2f89ca629f27d278351705a18682.
- CI for exact prior HEAD 4d3acc3d25ebcd56a8d65ae1e604d8f8f9d85984: CLI run 52142446537 completed SUCCESS; browser-live, Ubuntu and Windows jobs completed SUCCESS. Ubuntu and Windows both ran npm test, doctor, terminal doctor, package build, npm pack, global install, version/help, workspace listing and checksum steps. Windows additionally passed npm shims, pseudoconsole first launch and DPAPI; Linux correctly skipped Windows-only checks.
- Type audit run 52142446436 completed SUCCESS; typecheck job completed SUCCESS.
- Added a read-only CLI command: `witflag github checks summary --repo OWNER/NAME REF --allow-read` (actual positional form: `witflag github checks summary REF --repo OWNER/NAME --allow-read`). It fetches checks, applies the existing fail-closed summary, prints JSON and exits nonzero unless state is success. No write operation or merge is performed.
- Implementation commit: eddf947f8f2f2f89ca629f27d278351705a18682. New commit CI: see current workflow lookup; NOT TESTED until jobs complete.
- Public npm lookup on 2026-12-27 still reports @witflag/cli@0.1.1. No package publication attempted.
- P0 branch protection/signature remain unresolved; no administrative permissions changed. PRO-04-H/I, PRO-06 sustained contention, PRO-07 SBOM/licence/provenance/clean-machine acceptance, PRO-08 API/ACP and PRO-01/02/03/05 traceability remain open or NOT TESTED. macOS deferred.


## Autonomous follow-up, 2026-12-27 19:06 UTC

- Live repository lookup confirms the default branch is `main`; exact HEAD before this write: `9ad444c5c5be61af3876f80ac58db2b27c155e94`. Repository is public and connected account reports admin/push permission. Branch protection endpoint still reports `protected=false` and required status checks enforcement `off`.
- Exact SHA `eddf947f8f2f2f89ca629f27d278351705a18682`: CLI run `52149788789` completed SUCCESS; Ubuntu job `161257784269`, Windows job `161257784724`, browser-live job `161257784803` all SUCCESS. Windows-specific npm shim, pseudoconsole first launch and DPAPI steps SUCCESS. Linux correctly skipped Windows-only steps. Type audit run `52149788693`, job `161257784037`, SUCCESS.
- Added independent PRO-06 contention coverage in `apps/cli/test/sessions-contention.test.mjs`: a child process holds `BEGIN IMMEDIATE` for 350 ms while the session writer attempts a revision update. The test asserts the writer waits, completes within the configured 5-second SQLite busy timeout, and persists the new transcript and metadata. This tests a short lock, not sustained contention or crash/corruption recovery.
- No application production code changed. The test must not be marked PASS until its exact-SHA Windows and Linux CI completes.
- Public npm lookup on 2026-12-27 reports `@witflag/cli@0.1.1`; source manifest is `0.1.2` and `private: true`. No publish attempted.
- PRO-04-H/I branch protection/permissions, PRO-06 sustained contention and corruption recovery, PRO-07 SBOM/licence/provenance/clean-machine acceptance, PRO-08 API/ACP, PRO-01/02/03/05 traceability remain open or NOT TESTED. macOS remains deferred. Stable V1.0 remains NO GO.

## Automated verification, 2026-12-27 20:06 UTC

- Exact HEAD before the new test was `9d51cb71fad3d1a0a62e8d4feccd9eb67d01d5fd`; live GitHub commit search showed it was the latest main commit. Its parent is `9ad444c5c5be61af3876f80ac58db2b27c155e94`.
- Exact SHA `9d51cb71fad3d1a0a62e8d4feccd9eb67d01d5fd`: CLI run `52157186923` completed SUCCESS. Windows job `161281472676`: 251 tests, 246 pass, 0 fail, 5 skipped; contention test `ok 208`. Linux job `161281472704`: same 251/246/0/5 and `ok 208`. Browser-live job `161281472426`: 1 pass, 0 fail. Type audit run `52157186924`, job `161281472343`: SUCCESS. Windows additionally passed npm shims, pseudoconsole first launch and DPAPI; Linux skipped those Windows-only steps.
- Artifact checksums: Windows zip SHA-256 `d845a636ff562a2a51e929cbcf22d6b5e8e94eec8e7a40327fb05d4b8d792b72`; Ubuntu zip SHA-256 `4e1a555bdab88a381010d4c7232c8f5657c42c403181f54f8b9f9b09581de27d`. Packaging evidence only, not clean-machine customer acceptance.
- Added `apps/cli/test/sessions-sustained-contention.test.mjs` on main in commit `3d0a7c23c1dabd46df253e606f1f4b34ea7c687c`. It holds a cross-process SQLite `BEGIN IMMEDIATE` lock for 2.2 seconds and asserts the writer waits, completes within the 5-second busy timeout, and persists the newest transcript and metadata. This new test has no CI result yet: NOT TESTED.
- Public npm search on 2026-12-27 still reports `@witflag/cli@0.1.1`, published 9 days ago; no publish attempted.
- Deprecation warnings remain in type-audit install logs: inflight@1.0.6, boolean@3.2.0, lodash.isequal@4.5.0, glob@7.2.3. Origin mapping and full license inventory remain NOT TESTED.
- Branch protection/signature remain P0. PRO-04-H/I, PRO-06 crash/corruption recovery, PRO-07 SBOM/licence/provenance/clean-machine acceptance, PRO-08 API/ACP, PRO-01/02/03/05 traceability remain open or NOT TESTED. macOS deferred. Stable V1.0 NO GO.

## Automated follow-up, 2026-12-27 21:06 UTC

- Live main HEAD before correction: `4a85d301a49cbf5b994ab78a38a08749a912101e`; latest commit search confirmed it was the main tip.
- Exact sustained-contention SHA `3d0a7c23c1dabd46df253e606f1f4b34ea7c687c`: type audit run `52164367946` SUCCESS; CLI run `52164367912` FAILURE on both Windows job `161304451736` and Ubuntu job `161304451745`. Browser-live job `161304451420` SUCCESS.
- Exact logs show test `sessions-sustained-contention.test.mjs` failed at line 20 with `Invalid session`. Root cause: initial seed transcript contained only one user message; session validation requires an even-length alternating user/assistant history. This is a test-fixture defect, not evidence of a SQLite locking failure. The 2.2-second contention assertion was not reached.
- Correction published on main: `0aee6744f1991f6edf15504ef43e93619972c1a5`. The baseline now contains a valid user/assistant pair and metadata revision label `baseline`. No production code changed.
- The corrected test has no CI result yet: NOT TESTED. The prior failed run remains recorded as FAILURE; it is not relabeled.
- Public npm lookup on 2026-12-27 still reports `@witflag/cli@0.1.1`; no publish attempted. Branch protection/signature P0, PRO-04-H/I, PRO-06 crash/corruption recovery, PRO-07 SBOM/licences/provenance/clean-machine acceptance, PRO-08 API/ACP and PRO-01/02/03/05 traceability remain open or NOT TESTED. macOS deferred. Stable V1.0 NO GO.


## Automated follow-up, 2026-12-27 22:06 UTC

- Fresh public npm lookup on 2026-12-27 still reports `@witflag/cli@0.1.1`, published 9 days ago; no package publish attempted.
- Live GitHub read before this follow-up confirmed `main` HEAD `2bd38eee786489211606dd503619289b1fe78384`, parent `0aee6744f1991f6edf15504ef43e93619972c1a5`.
- Corrected sustained-contention SHA `0aee6744f1991f6edf15504ef43e93619972c1a5`: CLI workflow `52171533063` completed SUCCESS. Windows job `161327538735` and Ubuntu job `161327539154` both completed SUCCESS; their `npm test`, doctor, terminal doctor, package build, `npm pack`, global install, CLI invocation and archive checksum steps succeeded. Browser-live job `161327539129` SUCCESS. Type audit workflow `52171533066` completed SUCCESS. The prior SHA `3d0a7c23c1dabd46df253e606f1f4b34ea7c687c` remains a recorded FAILURE and is not relabeled.
- Exact corrected test source confirms a valid alternating user/assistant seed before acquiring the cross-process SQLite lock. The 2.2-second sustained contention scenario is now included in the successful Windows/Linux test workflows. Aggregate TAP totals for this SHA were not extracted: NOT TESTED.
- Added independent test `apps/cli/test/sessions-busy-timeout.test.mjs` in commit `69d9d632bf5ace4ac9be13cd8dc7b77e55dc5a05`. A second process holds `BEGIN IMMEDIATE` for 6.2 seconds while the writer has the configured 5-second busy timeout. The test asserts that the write fails with SQLITE_BUSY/database-locked, that failure occurs before lock release, and that the previously committed transcript and metadata remain unchanged after the lock holder exits. This test is published but its CI is NOT TESTED.
- The new busy-timeout test does not change production code. It checks failure atomicity at the configured lock deadline; it is not a test of power-loss durability or filesystem corruption.
- Branch protection/signature remain P0. PRO-04-H/I, PRO-07 SBOM/licence/provenance/clean-machine acceptance, PRO-08 API/ACP, and PRO-01/02/03/05 traceability remain open or NOT TESTED. PRO-06 crash/corruption recovery beyond existing abrupt-exit/rollback tests remains open. macOS deferred. Stable V1.0 NO GO.

## Automated verification, 2026-12-27 23:06 UTC

- Fresh live branch read confirmed main HEAD before this follow-up: 6bf3e1e0368eae3e0b8c243e6225b66ec9ccbec0; parent is busy-timeout test commit 69d9d632bf5ace4ac9be13cd8dc7b77e55dc5a05.
- Exact SHA 69d9d632bf5ace4ac9be13cd8dc7b77e55dc5a05: CLI run 52178624447 completed SUCCESS. Windows job 161350492968 and Ubuntu job 161350492636 both completed SUCCESS. Each reports 253 tests, 248 pass, 0 fail, 5 skipped. Browser-live job 161350492916 SUCCESS. Type audit run 52178624444, job 161350492302, SUCCESS.
- Windows steps passed npm tests, doctor, terminal doctor, package build, npm pack, isolated global install, version/help, workspace listing, archive checksum, npm shims, pseudoconsole first launch and DPAPI. Linux passed CLI/package/install steps and correctly skipped Windows-only checks.
- Exact logs include sessions-busy-timeout.test.mjs in the executed suite. The timeout scenario failed closed after the configured 5-second wait while the lock holder remained for 6.2 seconds, then confirmed the previously committed transcript and metadata were intact. This verifies the test as included in the successful exact-SHA CI; it is not a power-loss or filesystem-corruption certification.
- A follow-up assertion was added in commit 6bf3e1e0368eae3e0b8c243e6225b66ec9ccbec0: after SQLITE_BUSY and lock release, the same bound session retries a write successfully, proving the failed transaction did not advance its in-memory optimistic revision. This new assertion is NOT TESTED until CI for this exact new SHA completes.
- Branch read still reports protected=false, required status checks enforcement off; commit metadata remains unsigned. A direct branch-protection endpoint request returned HTTP 403 (resource not accessible by integration), so no additional protection details could be retrieved and no setting was changed.
- Public npm lookup on 2026-12-27 reports @witflag/cli@0.1.1; source manifest 0.1.2 remains private=true. No publish attempted.
- PRO-04-H/I remain incomplete; PRO-06 new retry assertion awaits CI; PRO-07 SBOM/licence/provenance/clean-machine acceptance NOT TESTED; PRO-08 API/ACP NOT TESTED; PRO-01/02/03/05 traceability NOT TESTED; macOS deferred. Stable V1.0 remains NO GO.


## Automated verification, 2026-12-28 00:06 UTC

- Fresh GitHub commit search confirmed live main HEAD before this documentation update: `e690843e5a919f8e9439366718cd21e4e6fde3cf`. The preceding application commit is `6bf3e1e0368eae3e0b8c243e6225b66ec9ccbec0`.
- Exact application SHA `6bf3e1e0368eae3e0b8c243e6225b66ec9ccbec0`: CLI workflow `52185673645` completed SUCCESS; Ubuntu job `161373270383`, Windows job `161373270393`, and browser-live job `161373270146` all completed SUCCESS. Type audit workflow `52185673659`, typecheck job `161373269951`, completed SUCCESS.
- Both Ubuntu and Windows executed `npm test --workspace @witflag/cli`, doctor, terminal doctor, package build, `npm pack`, isolated global install, version/help, workspace listing, and archive checksum. Windows additionally passed npm shims, pseudoconsole first launch, and DPAPI. Linux skipped those Windows-only steps as expected. Browser-live completed its Playwright test successfully.
- The exact commit diff adds a post-`SQLITE_BUSY` retry on the same session object and asserts the new transcript and metadata. This exact-SHA CI therefore covers the retry assertion. Detailed aggregate TAP counts were not captured in the returned job metadata: NOT TESTED for a numeric total; job conclusions are SUCCESS.
- No production SQLite code changed in this increment. The result verifies the tested retry path, not power-loss durability, filesystem corruption, or long-duration soak behavior.
- Open PR inventory was re-read: #19 and #22–#33 remain open, including the stacked Task Agent chain #30/#31/#33. No PR was merged or retargeted; their dependency ordering and maintainer review are preserved.
- Source manifest `apps/cli/package.json` on main is version `0.1.2`, `private: true`; public npm lookup on 2026-12-28 still reports `@witflag/cli@0.1.1`. No package publication attempted.
- API/ACP source paths queried at `apps/cli/src/server.mjs` and `apps/cli/src/acp.mjs` returned 404. This does not prove no API/ACP implementation exists elsewhere; repository-wide implementation mapping remains NOT TESTED. PRO-08 is not certified.
- PRO-04-H/I remain incomplete. The latest documented governance evidence still reports `protected=false` and required status checks enforcement off; direct branch-protection access previously returned HTTP 403. No administrative setting was changed. Commit signatures remain unverified.
- PRO-07 SBOM, complete transitive license inventory, provenance/signature, and clean-machine acceptance remain NOT TESTED. PRO-01/02/03/05 traceability closure remains NOT TESTED. macOS deferred. Stable V1.0 remains NO GO.


## Automated supply-chain precheck, 2026-12-28 01:06 UTC

- Fresh GitHub commit search confirmed main HEAD before this write: `eca0acde58fc307821017cff13fb3533f001cc7e`. The exact-SHA CI lookup for documentation-only commit `eca0acde` returned no associated workflow runs; this commit is NOT TESTED by CI.
- Fresh public npm lookup on 2026-12-28 reports `@witflag/cli@0.1.1`, public, last published 9 days ago. Source `apps/cli/package.json` is version `0.1.2`, `private: true`; no publish attempted.
- Parsed root `package-lock.json` directly from main; blob SHA `dd2aae7daa8475f331748c3684da1e41dfed04ca`. The monorepo lock contains 491 external `node_modules/` install entries excluding 35 first-party `@witflag/*` workspace links. All 491 external entries declare a license metadata value. Counts: MIT 406, ISC 43, BSD-2-Clause 7, Apache-2.0 9, BlueOak-1.0.0 9, BSD-3-Clause 11, Python-2.0 1, WTFPL OR ISC 1, WTFPL 1, 0BSD 1, MIT OR CC0-1.0 1, WTFPL OR MIT 1.
- The 35 first-party workspace packages have no license field in the lockfile. Root LICENSE is proprietary and grants no general redistribution rights. The metadata inventory does not prove legal compliance or contain licence texts. It includes Desktop and development dependencies and is NOT a CLI-only SBOM.
- Published precheck: `docs/cli/DEPENDENCY-LICENSE-PRECHECK-2026-12-28.md`, commit `66fd184d037b8ccab3292289ca61a6d163967448`. The new file was read back from main and its content verified. Workflow lookup for this documentation-only SHA returned no runs: NOT TESTED by CI.
- PRO-07 remains OPEN: CLI runtime dependency closure, SPDX/CycloneDX SBOM, notices/licence-text review, first-party distribution terms, vulnerability audit, provenance/signature, and clean-machine Windows/Linux acceptance NOT TESTED. No package, dependency, version, or lockfile was changed.
- Latest main HEAD after publication was independently confirmed by recent-commit search as `66fd184d037b8ccab3292289ca61a6d163967448`.
- PRO-04-H/I governance remains blocked by unavailable administrative branch-protection access; no setting changed. PRO-08 API/ACP mapping and implementation remain NOT TESTED. PRO-01/02/03/05 traceability closure remains NOT TESTED. macOS deferred. Stable V1.0 remains NO GO.


## Automated continuation, 2026-12-28 02:06 UTC

- Fresh GitHub commit search confirms the latest main commit before this checkpoint update: `7998e561b89cbc6dee538846f7845c67a93787d5` (message: docs(cli): checkpoint supply-chain licence precheck). The immediately preceding application commit remains `6bf3e1e0368eae3e0b8c243e6225b66ec9ccbec0`; the two intervening commits are documentation-only licence precheck and checkpoint commits.
- Exact application SHA `6bf3e1e0368eae3e0b8c243e6225b66ec9ccbec0`: fresh GitHub Actions lookup for event `push` returns CLI run `52185673645` and type-audit run `52185673659`, both completed with conclusion SUCCESS. This is the last verified application SHA; do not attribute those checks to later documentation-only HEAD `7998e561b89cbc6dee538846f7845c67a93787d5`.
- Exact latest documentation HEAD `7998e561b89cbc6dee538846f7845c67a93787d5`: workflow-run lookup for event `push` returned no associated workflow runs. CI for this documentation-only HEAD is NOT TESTED / no run found.
- Re-read `apps/cli/package.json`: version `0.1.2`, `private: true`, no direct npm dependencies, Node >=22.18.0. The CLI imports first-party workspace modules, so a CLI-only runtime dependency closure cannot be inferred from this manifest alone.
- Re-read the supply-chain precheck: root lockfile metadata covers 491 external install entries and 35 first-party workspace links, but it is monorepo-wide, not a CLI production SBOM. First-party package licensing terms, notices, actual licence texts, vulnerability results, provenance and clean-machine acceptance remain open.
- Fresh public npm search on 2026-12-28 still lists `@witflag/cli@0.1.1`, public, last published 9 days ago. No publish attempted.
- PR inventory re-read: #19 and #22–#33 remain open; the Task Agent PR chain #30/#31/#33 remains stacked. No PR merged, retargeted or modified.
- PRO-04-H/I remain incomplete. No authorized branch-protection/ruleset write was attempted in this run; previous direct branch-protection access returned HTTP 403. Protection state for the live branch was not re-read in this run: NOT TESTED. Do not repeat a historical `protected=false` value as a fresh observation.
- PRO-06 contention, sustained lock, busy-timeout and same-session retry coverage remain validated only on their recorded exact application SHAs and CI runs. Power-loss durability, physical corruption and long soak remain NOT TESTED.
- PRO-08 API/ACP repository-wide mapping and implementation remain NOT TESTED. PRO-01/02/03/05 traceability closure remains NOT TESTED. macOS remains deferred. Stable V1.0 remains NO GO.
- No application source, package manifest, dependency, lockfile, release, old repository or Desktop file was changed in this run. No secrets or permissions were modified.

## Next actions

1. Map the CLI runtime workspace dependency closure from actual imports and workspace manifests; generate a CLI-only SPDX or CycloneDX SBOM and validate it with an independent parser.
2. Review first-party package licensing policy and third-party notices before any distribution decision.
3. Map existing API/ACP code repository-wide before implementation; add contract tests only after identifying the actual entry points and protocol version.
4. Reconcile PRO-01/02/03/05 requirement IDs against source/tests/docs and mark each PASS only with an exact executable proof; otherwise retain NOT TESTED.
5. Obtain an authorized GitHub administration capability for branch rules and required checks; do not bypass repository permissions.
6. Preserve the existing stacked PR order; do not merge #19 or #22–#33 without their dependency and maintainer review.
