

## Automated PRO-08 source inventory, 2026-12-28 03:06 UTC

- Fresh GitHub commit search confirmed main HEAD before this grouped write: `b26199d55712004811eba85829df8ebdd89829f9`.
- Recursive Git tree for main returned 602 paths, `truncated=false`. Protocol paths include `packages/mcp/src/index.ts`, `packages/mcp/src/stdio.ts`, `packages/mcp/test/mcp.test.ts`, plus CLI MCP modules/tests.
- Inspected MCP package manifest: dependencies `@modelcontextprotocol/sdk ^1.17.0` and `ajv ^8.17.1`. Inspected implementation is an MCP **client** adapter (SDK Client, stdio/Streamable HTTP client transports, allowlisted tool registration, Ajv validation, pagination, per-call authorization). It is not evidence of an MCP server or ACP implementation.
- No ACP-named path or clearly named API server entry point was found in the recursive path inventory. GitHub code-search queries for `acp`, `json-rpc`, `Content-Length`, SDK/server/listen terms returned no results; connector search may omit matches, so this is not proof of absence. Repository-wide content mapping remains incomplete.
- Published `docs/cli/PRO-08-SOURCE-INVENTORY-2026-12-28.md` in the same grouped commit. API server, ACP, MCP server and protocol conformance remain NOT TESTED; no capability is marked PASS from this inventory.
- Exact application SHA `6bf3e1e0368eae3e0b8c243e6225b66ec9ccbec0` remains the last application SHA with recorded CLI and type-audit SUCCESS (runs `52185673645` and `52185673659`). No new application code was changed in this documentation-only commit.
- Fresh npm lookup on 2026-12-28 reports public `@witflag/cli@0.1.1`; source manifest remains `0.1.2`, `private: true`. No publish attempted.
- Branch-protection read through the GitHub integration again returned HTTP 403 (resource not accessible by integration). Repository metadata reports admin/push true, but that does not grant this integration access to the branch-protection endpoint. No settings changed. PRO-04-H/I remain incomplete; signatures remain unverified.
- PRs #19 and #22–#33 remain open in the latest listing; no merge or retarget performed. Task Agent stack #30/#31/#33 preserved.
- PRO-06 existing SQLite contention, busy-timeout and retry tests retain their exact prior-SHA CI evidence. Power-loss durability, physical corruption and long soak remain NOT TESTED. PRO-07 CLI-only SBOM, notices/license-text review, first-party distribution terms, vulnerability audit, provenance/signature and clean-machine acceptance remain NOT TESTED. PRO-01/02/03/05 traceability remains NOT TESTED. macOS deferred. Stable V1.0 NO GO.
- No application source, package manifest, dependency, lockfile, release, old repository, Desktop file, permission, or secret was changed.

## Next actions

1. Inspect generic source candidates for ACP method names, JSON-RPC framing and server transports; do not infer absence from path names or empty search results.
2. Specify ACP version, roles, transport, auth boundary and lifecycle before implementation.
3. Build protocol contract fixtures and negative tests before adding missing server/API functionality.
4. Build a CLI-only runtime dependency graph from actual imports/workspace manifests and generate/validate SPDX or CycloneDX.
5. Resolve GitHub ruleset/branch-protection administration through an authorized integration capability; do not bypass HTTP 403.
6. Continue PRO-01/02/03/05 traceability with exact source/test evidence; preserve all NOT TESTED labels until executed.
