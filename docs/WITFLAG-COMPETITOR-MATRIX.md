# WITFLAG CODE — Matrice comparative des concurrents

Date : 17 décembre 2026. Sources : documentation publique des éditeurs et
comparatifs publics 2026 (OpenCode, Claude Code, Codex, Cursor, Gemini CLI,
Copilot, Cline, Aider — pages officielles/docs croisées le 17/12/2026).
Statut : **documenté, NOT TESTED** — aucun concurrent n'a été exécuté ici.
Ne pas déclarer de parité sans preuve d'exécution (blueprint §35).

| Fonction | OpenCode | Claude Code | Codex | Cursor | Gemini CLI / Copilot / Cline / Aider | WITFLAG (vérifié sur main + cette PR) |
|---|---|---|---|---|---|---|
| Interface | TUI + desktop + IDE ext. | CLI + IDE/desktop/web | CLI + IDE + cloud | IDE (fork VS Code) + CLI agent | Gemini CLI : CLI ; Copilot : IDE/CLI ; Cline : extension IDE ; Aider : CLI | TUI plein écran + Desktop Electron (moteurs non encore unifiés) |
| Multi-provider / BYOK | 75+ providers, custom OpenAI-compat | Claude (+Bedrock/Vertex/gateway) | OpenAI (+local --oss) | Multi-modèles via Cursor, BYOK borné | Gemini : Google ; Copilot : GitHub ; Cline : BYOK large ; Aider : BYOK large | Catalogue 288 providers, `/connect` clé masquée + validation live (tests verts) |
| Modèles locaux | Oui (Ollama/LM Studio…) | Non confirmé | Via --oss | Non (hosted only) | Copilot CLI : endpoint custom documenté | Ollama/LM Studio dans le catalogue (local sans clé) |
| Modes Plan/Build/Review | Build/Plan primaires | Plan mode + permissions fines | Approval + sandbox modes | Run modes, auto-review | Aider : modes chat/architect/editor | Chat + `/code` ; Plan/Review : PR #22 non mergée |
| Subagents / délégation | Agents configurables, @mention | Subagents fichiers `.claude/agents` | Subagents `config.toml` | Cloud agents VM isolées | Gemini : subagents + A2A ; Copilot CLI : délégation auto | `packages/agents` testé (parallel/mailbox/supervision) ; UI absente |
| MCP | Client stdio/HTTP | Client stdio/HTTP (`.mcp.json`) | Client + serveur MCP | Client MCP | Gemini/Cline/Copilot : client MCP documenté | Client stdio testé ; multi-serveurs/HTTP : PR #26, marketplace PR #27/#28 — non mergés |
| Hooks / skills / plugins | Plugins (hooks via API plugin) | Hooks + Skills + Plugins | Hooks + Skills | Hooks + Skills + plugins | Claude-like : hooks documentés (plusieurs) | Packages extensions/plugins testés unitairement ; intégration CLI non vérifiée |
| Fichier d'instructions | `AGENTS.md` | `CLAUDE.md` | `AGENTS.md` | `.cursor/rules`, `AGENTS.md` | `AGENTS.md`/`GEMINI.md` selon outil | AGENTS.md : non vérifié dans le code audité |
| Permissions / sandbox | allow/ask/deny | Modes + règles + sandbox OS | Approval + sandbox OS | Allowlist/auto-review | Variable | Approbation diff par édition ; sandbox OS non vérifié |
| Non-interactif / CI | `opencode run`, `serve`, SDK | `claude -p` | `codex exec` | `agent -p` | `gemini -p` | Headless/JSON : non vérifié (bin CLI à auditer lot 02) |
| Checkpoints / rewind | Worktrees documentés | Checkpoints + `/rewind` | Sandbox + sessions | Undo éditeur | Variable | Checkpoints git + restore testés |
| Scroll conversation TUI | TUI avec historique défilant | Terminal natif | Terminal natif | IDE (scroll natif) | Terminal natif | **Cette PR** : scrollbar réelle souris/clavier + follow |
| Copy réponse | Presse-papiers natif IDE/terminal | Terminal natif | Terminal natif | IDE natif | IDE/terminal natif | **Cette PR** : `[Copy response]`, `/copy`, Ctrl+Y, presse-papiers OS réel |

## Fonctions concurrentes absentes du blueprint (à arbitrer, lot 35)

1. **Mode headless scriptable + sortie JSON** (`run -p`, `exec`) — tous les
   concurrents l'ont ; WITFLAG doit le vérifier/ajouter (Lot 02).
2. **Serveur/SDK attachable** (OpenCode `serve`, Claude Agent SDK) — absent du backlog explicite.
3. **Cloud agents isolés** (Cursor/Codex) — hors périmètre actuel, ne pas promettre.
4. **Checkpoints conversationnels `/rewind`** (Claude Code) — le blueprint a les checkpoints fichiers ; l'annulation conversationnelle reste à cadrer.
5. **Worktree tools exposés à l'agent** (OpenCode 2026) — partiellement présent via `git.mjs`, à exposer en outil.

Licences : ne pas copier de code propriétaire. OpenCode (MIT) et Codex CLI
(Apache-2.0) sont les références d'architecture citées dans le code existant.
