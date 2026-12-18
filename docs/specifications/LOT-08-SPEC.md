# LOT-08-SPEC — Agents spécialisés

## 1. Exigences (cahier des charges maître, Lot 08)
Agents spécialisés : Task, Architect, Coding, Frontend, Backend, Database, Testing, Browser, Debug, Security, Review, Git, DevOps, Deployment, Research, Documentation, UI/UX, Performance, Migration, Supervisor (catalogue proposé).

## 2. Objectif utilisateur
Permettre la création et l'utilisation d'agents spécialisés avec des rôles, capacités et budgets configurables.

## 3. Architecture
- `packages/agents/src/index.ts` : `profiles` (8 rôles: planner, architect, executor, browser, tester, debugger, reviewer, documentation), `defaultCapabilities`, `connectProfileToRoute`
- `packages/agents/src/definition.ts` : `AgentDefinition`, `defineAgent`
- `packages/agents/src/assignment.ts`, `delegation.ts`, `parallel.ts`, `supervision.ts`, `verification.ts`
- `apps/cli/src/task-agent.mjs` : `TASK_AGENTS`, `toolsForRole`

## 4. Rôles implémentés
planner, architect, executor, browser, tester, debugger, reviewer, documentation

## 5. Capacités par rôle
Chaque rôle a un ensemble de capacités par défaut (workspace.read, workspace.write, terminal.execute, browser.navigate, browser.interact, network.request, external.publish, spending.incur)

## 6. Preuves
- `packages/agents/test/agents.test.ts` : tests verts
- `toolsForRole()` dans task-agent.mjs mappe chaque rôle à ses outils autorisés

## Agent Manager Desktop (Mission 07)

### Livré
- Vue « Agent Manager » (AgentManager/AgentCard/AgentEditor) : catalogue des 20 agents
  spécialisés issus du catalogue canonique (SPECIALIZED_AGENTS de packages/agents, commité),
  filtre, création d'instance par agent, configuration (provider/modèle indépendants, catalogue
  de modèles par provider, budget), duplication (identifiant unique, permissions jamais élargies),
  activation/désactivation, suppression (gate en deux temps).
- Le processus principal valide rôles/spécialités contre profiles de packages/agents (bundle
  agent-catalog.cjs) et permissions contre les capabilities de packages/policy.
- Section « Your agents » : instances hors catalogue (custom + doublons) pilotables depuis l'UI.
- Persistance : userData/witflag-agents.json, hydratation au démarrage.

### Preuves
- E2E : 20 cartes affichées, création custom, provider/modèle indépendants, duplication,
  activation/désactivation, suppression, persistance après redémarrage — 24 PASS.
