# LOT-03-SPEC — Application Desktop

## 1. Exigences (cahier des charges maître, Lot 03)
Application Desktop : explorateur, conversation, tâches, agents, MCP, terminal, navigateur, settings.

## 2. Objectif utilisateur
Fournir une interface graphique professionnelle (Electron + React + Monaco) avec toutes les fonctions de la CLI, plus un explorateur de fichiers, un éditeur de code, un comparateur de modifications, des multi-onglets, des panneaux redimensionnables et un navigateur intégré.

## 3. Architecture
- `apps/desktop/main.cjs` : processus principal Electron avec gestionnaires IPC (workspace, provider, chat, browser, mission, task)
- `apps/desktop/preload.cjs` : pont `contextBridge` exposant `window.witflag` au renderer
- `apps/desktop/src/main.tsx` : renderer React avec éditeur Monaco, panneau latéral, onglets, settings
- `apps/desktop/workspace-host.ts` : gestion du workspace (fichiers, git, memory)

## 4. Écrans concernés
- Editor, Search, Agent Studio, Mission Control, Memory Center, Extensions, Browser, Settings

## 5. Composants clés
- `main.tsx` : composant App principal avec état (workspace, files, chat, provider, settings)
- `edit-draft.tsx` : éditeur de brouillon avec comparateur
- `browser-preview.tsx` : aperçu navigateur
- `memory-center.tsx` : centre de mémoire
- `mission-control.tsx` : contrôle de mission (kanban des tâches)
- `agent-studio.tsx` : studio d'agents
- `extensions.tsx` : gestionnaire d'extensions
- `style.css` : styles (panneaux redimensionnables, thèmes dark/light)

## 6. IPC Desktop (main.cjs)
workspace:open/list/read/save/git, provider:key:set/status/delete/budget/usage/chat/catalog, chat:start/cancel, memory:append/list, continuity:save/load, mission:save-plan/load/load-latest, conversation:load/save, browser:launch/act/screenshot/text/close/pause/resume/mode/newTab/closeTab/switchTab/tabs/activeTab, task:plan-create/load/load-latest/confirm/start/pause/resume/cancel/retry, task:subscribe

## 7. Micro-tâches
| ID | Description | État | Résultat réel |
|---|---|---|---|
| MT-03-01 | Fenêtre Electron avec préload isolé (sandbox) | FAIT | main.cjs, preload.cjs |
| MT-03-02 | Explorateur de fichiers | FAIT | main.tsx (aside EXPLORER) |
| MT-03-03 | Éditeur de code (Monaco) | FAIT | main.tsx (monaco.editor) |
| MT-03-04 | Conversation avec streaming | FAIT | main.tsx (sendChat, onChatEvent) |
| MT-03-05 | Panneau TASKS (Lot 42) | FAIT | main.tsx (tasks-panel aside) |
| MT-03-06 | Navigateur intégré | FAIT | main.tsx (BrowserPreview), main.cjs (browser IPC) |
| MT-03-07 | Settings | FAIT | main.tsx (settings section) |
| MT-03-08 | Panneaux redimensionnables/rétractables | FAIT | style.css (resize, overflow:auto) |

## 8. Critères d'acceptation
- Build Vite + esbuild réussit
- Fenêtre Electron s'ouvre avec sandbox activée
- Pas de fuite de secrets (contextIsolation, nodeIntegration:false)

## 9. Preuves
- Build Desktop : `npm run build` réussit (37s environ)
- IPC main.cjs : gestionnaires task: ajoutés dans cette mission

## 8. Mission 07 (17/12/2026) — Correctif runtime + contrats TypeScript

### Cause racine
- preload.cjs : SyntaxError (await dans une flèche non-async, browserNewTab) introduite par le
  merge Mission 06 — Electron ne chargeait pas le pont, window.witflag n'existait pas, tout le
  renderer était mort au runtime. Le build Vite (qui ne compile pas preload.cjs) masquait le problème.
- Méthodes IPC Task/Agent présentes dans main.cjs mais absentes du preload.
- main.tsx référençait des états (agents, agentEditValue) et une fonction (agentDuplicate) non
  définis — ReferenceError au runtime.

### Livré
- preload.cjs réécrit en contrat lisible (multi-lignes), tous les canaux pontés
  (task:plan-edit/delete/reorder/regenerate/save, agent:* complet).
- TypeScript strict : tsconfig.json + src/types/witflag.ts (contrat window.witflag complet) +
  typecheck en CI (.github/workflows/witflag-desktop.yml).
- Architecture : main.tsx allégé (entrée), App.tsx (composition), components/agents +
  components/tasks, services/ipc.ts, stores purs testables (task-store.cjs, agent-store.cjs).
- Vues séparées : Tasks (Task Agent) et Agents (Agent Manager).
- Catalogue canonique de 20 agents (SPECIALIZED_AGENTS de packages/agents), plus de duplication inline.
- Persistance des agents et des plans de tâches (userData JSON, durcissement type vault).

### Preuves
- Smoke Electron 12/12 PASS ; E2E fonctionnel 24 PASS (docs/WITFLAG-MISSION-07-REPORT.md).
- Matrice IPC exécutable : docs/specifications/IPC-CONTRACTS.md + apps/desktop/test/ipc-contracts.test.mjs.
