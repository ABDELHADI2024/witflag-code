# LOT-09-SPEC — Agents personnalisés

## 1. Exigences (cahier des charges maître, Lot 09)
Agents personnalisés : création, configuration (provider, modèle, outils, permissions, budget),
activation/désactivation, duplication, import, export.

## 2. Objectif utilisateur
Permettre à l'utilisateur de créer et gérer ses propres agents au-delà du catalogue spécialisé,
avec des permissions et un budget maîtrisés.

## 3. Architecture
- `apps/desktop/agent-store.cjs` : `AgentRegistry` (pur, testable) — create/configure/edit/enable/
  disable/remove/duplicate/import/export/loadAll/snapshot.
- `apps/desktop/main.cjs` : handlers IPC `agent:*` (`trusted(e)`), persistance
  `userData/witflag-agents.json` (écriture atomique 0600, durcissement type vault).
- `apps/desktop/preload.cjs` : agentCreate/agentEdit/agentDuplicate/agentConfigure/agentEnable/
  agentDisable/agentDelete/agentImport/agentExport/agentList/agentMessage/onAgentEvent/agentSubscribe.
- `apps/desktop/src/components/agents/` : AgentManager (formulaire custom + section « Your agents »),
  AgentEditor (provider/modèle indépendants, catalogue de modèles par provider), AgentCard.
- Contrat TypeScript : `apps/desktop/src/types/witflag.ts` (AgentInstance, AgentCreateInput,
  AgentConfigureInput, AgentMessageInput, AgentEventData).

## 4. Règles de sécurité
- Les agents ne contiennent jamais de secrets : les clés vivent uniquement dans le vault OS
  (safeStorage), hors du périmètre duplication/export.
- Permissions validées contre les `Capability` de `packages/policy` ; un budget positif exige la
  capability `spending.incur`.
- Duplication : identifiant unique garanti (suffixes -2, -3…), configuration copiée sans
  élargissement, état runtime (tasks/history) réinitialisé, état `idle`.
- `agent:import` valide la définition complète (plus d'injection arbitraire) ; un message vers une
  cible désactivée est refusé.

## 5. Écarts documentés
- Import/export : IPC implémenté et validé (`agent-store.test.mjs`), boutons UI Desktop non câblés.
- Messagerie inter-agents : IPC + file bornée (`MAX_MESSAGE_DEPTH=10`), UI non câblée.

## 6. Preuves
- `apps/desktop/test/agent-store.test.mjs` : 13 tests verts (validation, duplication, cycle de vie,
  hydratation persistance, sérialisation).
- E2E fonctionnel : E05 création custom, E06/E07 provider/modèle indépendants, E08 duplication,
  E09 activation/désactivation, E10 suppression contrôlée, E20 persistance après redémarrage —
  24 PASS, 0 FAIL (`docs/WITFLAG-MISSION-07-REPORT.md`).