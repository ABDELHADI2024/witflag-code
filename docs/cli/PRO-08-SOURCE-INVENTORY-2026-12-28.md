# PRO-08 source inventory — 2026-12-28 03:06 UTC

Repository: `ABDELHADI2024/witflag-code`
Branch: `main` only.
Observed main HEAD before this grouped documentation commit: `b26199d55712004811eba85829df8ebdd89829f9`.

## Evidence collected

- GitHub recursive tree endpoint returned 602 paths with `truncated=false`.
- Protocol-related paths include `packages/mcp/package.json`, `packages/mcp/src/index.ts`, `packages/mcp/src/stdio.ts`, `packages/mcp/test/mcp.test.ts`, and CLI MCP modules/tests.
- No path containing an ACP-specific name or a clearly named HTTP/API server entry point appeared in the recursive path inventory. This is a path-level finding only; it is NOT proof that no API/ACP-related code exists under generic filenames.
- GitHub code-search queries for `acp`, `json-rpc`, `Content-Length`, `@modelcontextprotocol/sdk`, `McpServer`, `createServer`, and `listen(` returned no matches. Because the search connector can omit results, these empty results are not treated as proof of absence.
- The inspected `packages/mcp/package.json` declares `@modelcontextprotocol/sdk ^1.17.0` and `ajv ^8.17.1`.
- `packages/mcp/src/index.ts` implements an MCP client adapter: `connectTransport`, paginated `listPages`, allowlisted tool registration, Ajv schema validation, per-call forwarding, and disconnect. It imports the SDK `Client`, not an MCP server.
- `packages/mcp/src/stdio.ts` re-exports SDK client transports (stdio and Streamable HTTP), auth and Ajv.
- `packages/mcp/test/mcp.test.ts` tests allowlisted tool registration, authorization denial, schema rejection, successful call, and disconnect.

## PRO-08 status

| Capability | Evidence | Status |
|---|---|---|
| MCP client integration | `packages/mcp/src/index.ts` and `stdio.ts` | Source present; prior test file present; exact current-main CI not re-run in this inventory |
| MCP server endpoint | No server implementation identified in inspected paths; client adapter is not a server | NOT TESTED / not established |
| ACP protocol | No ACP-specific path or confirmed implementation found | NOT TESTED |
| Public/local HTTP API | No API server entry point established by this path inventory | NOT TESTED |
| API/ACP contract conformance | No contract suite identified in this pass | NOT TESTED |

Do not describe the existing MCP client as an ACP implementation or as an HTTP API server. Do not introduce a protocol implementation until the intended ACP version, transport, authentication boundary, lifecycle, and compatibility contract are specified.

## Next engineering steps

1. Search source contents and imports repository-wide for generic server creation, JSON-RPC framing, ACP method names, and transport adapters; inspect every candidate file, not only path names.
2. Record the intended ACP specification/version and required client/server roles.
3. Define protocol fixtures and negative tests (invalid framing, oversized messages, unknown methods, cancellation, disconnect, auth failures).
4. Implement only the missing role(s), preserving explicit tool authorization and bounded payloads.
5. Run exact-SHA Linux and Windows CI before marking any capability PASS.

## Boundaries

This is a source inventory, not an implementation or certification. No source code, package manifest, dependency, lockfile, release, Desktop file, old repository, permission, or secret was changed in this inventory.
