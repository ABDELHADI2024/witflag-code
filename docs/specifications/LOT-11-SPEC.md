# LOT-11-SPEC — MCP multi-serveurs

## 1. Exigences (cahier des charges maître, Lot 11)
MCP multi-serveurs : STDIO, Streamable HTTP, SSE legacy, tools/resources/prompts, OAuth/API key, reconnexion, logs, permissions, configuration globale/projet.

## 2. Objectif utilisateur
Connecter et gérer plusieurs serveurs MCP (Model Context Protocol) pour étendre les capacités de l'agent.

## 3. Architecture
- `apps/cli/src/mcp.mjs` : client MCP stdio
- `apps/cli/src/mcp-hub.mjs` : hub MCP multi-serveurs (ajouté dans la chaîne A)
- `apps/cli/src/mcp-market.mjs` : marketplace MCP (ajouté dans la chaîne A)
- `packages/mcp/src/index.ts` : client MCP de base
- `packages/mcp/src/stdio.ts` : transport stdio
- `apps/cli/src/agent.mjs` : `call_mcp` outil dans inspectAgent

## 4. Micro-tâches
| ID | Description | État | Résultat réel |
|---|---|---|---|
| MT-11-01 | Client MCP stdio | FAIT | packages/mcp, apps/cli/src/mcp.mjs |
| MT-11-02 | Hub MCP multi-serveurs | FAIT | apps/cli/src/mcp-hub.mjs |
| MT-11-03 | Appel d'outil MCP dans l'agent | FAIT | inspectAgent `call_mcp` |
| MT-11-04 | Configuration globale/projet | PARTIAL | PR #26 (multi-mcp) |

## 5. Preuves
- PR #26, #27, #28 (MCP multi-serveurs, marketplace) : mergés dans la consolidation
- `packages/mcp/test/mcp.test.ts` : tests verts
