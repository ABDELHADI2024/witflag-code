# Matrice des contrats IPC Desktop (Mission 07, M07-FIX-003)

Source de vérité exécutable : `apps/desktop/test/ipc-contracts.test.mjs` (vérifie à chaque
`npm test` que cette matrice reste vraie : syntaxe, correspondance preload ↔ main, surface
TypeScript, absence de fuite `ipcRenderer`, parité des capabilities avec `packages/policy`).

Règles appliquées en permanence :

- Aucune méthode n'est exposée sans handler fonctionnel dans `main.cjs`.
- Aucun handler n'accepte des paramètres non validés ni ne contourne les permissions du
  moteur (rôles/spécialités/capacités validés contre `packages/agents` et `packages/policy`).
- `ipcRenderer` n'est jamais exposé au renderer : uniquement des fonctions typées via
  `contextBridge` (`preload.cjs`), contrat TypeScript dans `apps/desktop/src/types/witflag.ts`.
- Chaque handler appelle `trusted(e)` (sender = fenêtre principale, frame = main frame,
  URL = `dist/index.html`) sauf les deux handlers d'auto-update non exposés (voir plus bas).

## Task Agent (Lot 07/42)

| Méthode React | preload.cjs | Canal IPC | Handler main.cjs | Moteur | Paramètres | Résultat | Événements |
|---|---|---|---|---|---|---|---|
| taskPlanCreate | taskPlanCreate | task:plan-create | ipcMain.handle | TaskPlanRegistry.createPlan (task-store.cjs) | plan{id?,goal,level,tasks[]} | {id,plan} | plan-created |
| taskPlanLoad | taskPlanLoad | task:plan-load | ipcMain.handle | TaskPlanRegistry.get | planId | {id,plan} | — |
| taskPlanLoadLatest | taskPlanLoadLatest | task:plan-load-latest | ipcMain.handle | taskRegistry.plans (max createdAt) | — | {id,plan} | — |
| taskPlanConfirm | taskPlanConfirm | task:plan-confirm | ipcMain.handle | TaskPlanRegistry.confirm (draft + ≥1 tâche) | planId | {id,status} | plan-confirmed |
| taskPlanStart | taskPlanStart | task:plan-start | ipcMain.handle | TaskPlanRegistry.start + runPlan/runTask | planId | {id,status} | plan-started, task-started, task-updated, plan-updated |
| taskPlanPause | taskPlanPause | task:plan-pause | ipcMain.handle | TaskPlanRegistry.pause | planId | {id,status} | plan-paused |
| taskPlanResume | taskPlanResume | task:plan-resume | ipcMain.handle | TaskPlanRegistry.resume + re-exécution (beginPlanExecution) | planId | {id,status} | plan-resumed, task-* |
| taskPlanCancel | taskPlanCancel | task:plan-cancel | ipcMain.handle | TaskPlanRegistry.cancel | planId | {id,status} | plan-cancelled |
| taskPlanRetry | taskPlanRetry | task:plan-retry | ipcMain.handle | TaskPlanRegistry.retry | planId,taskId | {id,progress} | task-retried |
| taskPlanEdit | taskPlanEdit | task:plan-edit | ipcMain.handle | TaskPlanRegistry.editTask (draft/confirmed uniquement) | planId,taskId,patch | {id,progress} | plan-unconfirmed?, task-edited |
| taskPlanDelete | taskPlanDelete | task:plan-delete | ipcMain.handle | TaskPlanRegistry.deleteTask (refus si dépendances) | planId,taskId | {id,progress} | task-deleted |
| taskPlanReorder | taskPlanReorder | task:plan-reorder | ipcMain.handle | TaskPlanRegistry.reorder (draft uniquement) | planId,from,to | {id,progress} | task-reordered |
| taskPlanRegenerate | taskPlanRegenerate | task:plan-regenerate | ipcMain.handle | TaskPlanRegistry.regenerate (draft uniquement) | planId,tasks[] | {id,progress} | plan-regenerated |
| taskPlanSave | taskPlanSave | task:plan-save | ipcMain.handle | persistance userData/witflag-task-plans.json | planId | {saved,id} | — (persist) |
| onTaskEvent | onTaskEvent | task:event (push main→renderer) | ipcMain.on task:subscribe + emitTaskEvent | — | cb | désabonnement | — |
| taskPlansSubscribe | taskPlansSubscribe | task:subscribe (send) | ipcMain.on | taskRegistry.list() | — | push task:plans (non ponté preload ; l'UI hydrate via les événements) | — |

Exécution réelle : `runPlan`/`runTask` (main.cjs) — planification bornée à `MAX_PARALLEL_TASKS=4`
tâches prêtes concurrentes (Lot 10), dépendances respectées via `readyTasks`, pause/cancel
stopent la planification, les tâches en vol finissent sans écraser l'état `cancelled`.
Chaque tâche exécute `workspace.chat({providerId:"synthetic",...})` — provider de fixture,
aucun réseau. Persistance : chaque mutation émet un événement qui déclenche
`persistTaskPlans()` (écriture atomique, durcissement type vault).

## Agent Manager (Lot 08/09/10/11/12)

| Méthode React | preload.cjs | Canal IPC | Handler main.cjs | Moteur | Paramètres | Résultat | Événements |
|---|---|---|---|---|---|---|---|
| agentCreate | agentCreate | agent:create | ipcMain.handle | AgentRegistry.create (agent-store.cjs) | agentDef{id,role,specialty,provider?,model?,tools?,permissions?,budget?,context?} | {id,state} | agent-created |
| agentEdit | agentEdit | agent:edit | ipcMain.handle | AgentRegistry.edit | agentId,patch | {id,agent} | agent-edited |
| agentDuplicate | agentDuplicate | agent:duplicate | ipcMain.handle | AgentRegistry.duplicate (id unique garanti, permissions jamais élargies, état runtime réinitialisé) | agentId,newId? | {id,state} | agent-created |
| agentConfigure | agentConfigure | agent:configure | ipcMain.handle | AgentRegistry.configure | agentId,config | {id,agent} | agent-configured |
| agentEnable | agentEnable | agent:enable | ipcMain.handle | AgentRegistry.enable | agentId | {id,state} | agent-enabled |
| agentDisable | agentDisable | agent:disable | ipcMain.handle | AgentRegistry.disable | agentId | {id,state} | agent-disabled |
| agentDelete | agentDelete | agent:delete | ipcMain.handle | AgentRegistry.remove | agentId | {id} | agent-deleted |
| agentImport | agentImport | agent:import | ipcMain.handle | AgentRegistry.importAgent (validation complète, remplacement autorisé) | agentDef | {id} | agent-imported |
| agentExport | agentExport | agent:export | ipcMain.handle | AgentRegistry.exportAgent (sérialisable, sans callback) | agentId | {id,agent} | — |
| agentList | agentList | agent:list | ipcMain.handle | AgentRegistry.snapshot (instances complètes) | — | AgentInstance[] | — |
| agentMessage | agentMessage | agent:message | ipcMain.handle | file de messages bornée (MAX_MESSAGE_DEPTH=10) ; refus si cible désactivée | msg{from,to,type,payload?,depth?} | {accepted} | agent-message |
| onAgentEvent | onAgentEvent | agent:event (push main→renderer) | ipcMain.on agent:subscribe | — | cb | désabonnement | — |
| agentSubscribe | agentSubscribe | agent:subscribe (send) | ipcMain.on | — | — | push agent:list (non ponté preload ; l'UI hydrate via agentList + événements) | — |

Validation moteur : rôles/spécialités contre `profiles` (bundle `agent-catalog.cjs` issu de
`packages/agents`, catalogue canonique `SPECIALIZED_AGENTS` — 20 agents, jamais dupliqués) ;
permissions contre les 8 `Capability` de `packages/policy` ; budget positif ⇒ capability
`spending.incur` obligatoire. Persistance : `userData/witflag-agents.json` (écriture
atomique 0600, durcissement type vault, hydratation au démarrage, entrées corrompues ignorées).
Les agents ne contiennent jamais de secrets : les clés vivent uniquement dans le vault OS
(`safeStorage`), hors du périmètre duplication/export.

## Workspace / Providers / Mémoire / Navigateur (existant, inchangé par la Mission 07)

| Domaine | Méthodes preload | Canaux | Handler |
|---|---|---|---|
| Workspace | extensionCatalog, openWorkspace, listFiles, search, readFile, saveDraft, gitQuery | extensions:catalog, workspace:open/list/read/save/search/git, workspace:git | ipcMain.handle + trusted(e) |
| Providers | setProviderKey, providerKeyStatus, deleteProviderKey, providerBudget, providerUsage, providerChat, providerCatalog, chatStart, chatCancel, onChatEvent | provider:key:set/status/delete, provider:budget, provider:usage:get, provider:chat, provider:catalog, provider:chat:start/cancel, provider:chat:event | ipcMain.handle + trusted(e) ; clés chiffrées safeStorage, routes approuvées par dialog |
| Mémoire/continuité/missions | memoryAppend, memoryList, continuitySave, continuityLoad, missionSavePlan, missionLoad, missionLoadLatest, conversationLoad, conversationSave | memory:append/list, continuity:save/load, mission:save-plan/load/load-latest, conversation:load/save | ipcMain.handle + trusted(e) ; SQLite workspace (packages/persistence) |
| Navigateur | browserLaunch, browserAct, browserScreenshot, browserText, browserClose, browserPause, browserResume, browserMode, browserNewTab, browserCloseTab, browserSwitchTab | browser:launch/act/screenshot/text/close/pause/resume/mode/newTab/closeTab/switchTab | ipcMain.handle + trusted(e) ; confinement réseau côté main |

## Handlers main sans exposition preload (volontaires, surveillés par le test)

| Canal | Raison |
|---|---|
| update:install, update:dismiss | cycle de vie auto-updater ; non pontés (aucun appel renderer) |
| browser:tabs, browser:activeTab | réservés au chantier confinement navigateur |

Le test `ipc-contracts.test.mjs` compare cet ensemble à la réalité : tout nouveau handler non
exposé doit être explicitement ajouté et revu.

## Canal push non ponté

`agent:subscribe` et `task:subscribe` renvoient un instantané initial sur `agent:list` /
`task:plans`. Ces canaux ne sont pas pontés par preload (l'UI hydrate via `agentList()` et
les événements). Documenté ici pour éviter qu'un futur lecteur ne croie à une fuite.