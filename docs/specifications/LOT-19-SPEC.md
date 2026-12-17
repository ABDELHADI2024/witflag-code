# LOT-19-SPEC — Gestion du contexte

## 1. Exigences (cahier des charges maître, Lot 19)
Contexte, tokens, compression, streaming.

## 2. Objectif utilisateur
Gérer efficacement le contexte de conversation (tokens, compression, streaming) pour optimiser les coûts et les performances.

## 3. Architecture
- `apps/cli/src/context-budget.mjs` : budgétisation du contexte (ajouté dans PR #25)
- `apps/cli/src/context-memory.mjs` : mémoire de contexte
- `apps/cli/src/context-refresh.mjs` : rafraîchissement de l'index
- `apps/cli/src/context-search.mjs` : recherche dans le contexte
- `apps/cli/src/context-select.mjs` : sélection de contexte
- `apps/cli/src/context-symbols.mjs` : symboles du contexte
- `packages/context/src/*.ts` : memory, compression, index, retrieval, shared-memory

## 4. Micro-tâches
| ID | Description | État | Résultat réel |
|---|---|---|---|
| MT-19-01 | Budgétisation du contexte | FAIT | `context-budget.mjs` (PR #25) |
| MT-19-02 | Compression de mémoire | FAIT | `packages/context/src/memory-compression.ts` |
| MT-19-03 | Indexation du contexte | FAIT | `context-refresh.mjs`, `context-index.mjs` |
| MT-19-04 | Recherche sémantique | PARTIAL | `context-search.mjs` |

## 5. Preuves
- PR #25 (context-budget) : mergé dans la consolidation
- `packages/context/test/*.test.ts` : tests verts
