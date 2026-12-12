# Checkpoint — 2026-12-12

Dépôt : ABDELHADI2024/witflag-code · Branche : main
HEAD : `a05c274` (feat(cli): wire git restore) — CI CLI + type audit : success.

## Réalisé dans cette session
- LOT-00 : audit complet exécuté localement — install PASS, tests packages
  **391/391 PASS**, tests workspace CLI **87 PASS / 5 skipped** (live gatés),
  typecheck PASS, doctor PASS, packaging PASS (194.4 kb),
  browser-live réel (Chromium) PASS 1/1. Voir `LOT-00-AUDIT-INITIAL.md`.
- LOT-04 (partiel) : `restoreCheckpointFile` existait en bibliothèque mais
  n'était exposé par aucune commande CLI. Câblage `witflag git restore FILE
  --checkpoint ID --expected-hash SHA256` (TTY + approbation interactiva,
  même garde que `git commit`), `openGitCheckpoints.get(id)` ajouté,
  options parseur déclarées, 2 tests CLI ajoutés. CI verte.

## Anomalies relevées
- Le runner racine `npm test` ne découvre que `packages/*/test/*.test.ts` :
  les tests `apps/cli/test/*.mjs` ne tournent que via le job workspace CI
  (87 pass / 5 skipped). À documenter ou unifier (risque de faux vert local).
- Providers live : NOT TESTED (aucun credential dans l'environnement).
- Vault live : BLOCKED hors CI (compte jetable requis, par conception).

## Prochaine tâche
LOT-05 (sécurité P0) : audit Permission Engine / terminal / fichiers,
puis LOT-01 (contrats providers), LOT-02 (commandes sessions/quota/github manquantes).
