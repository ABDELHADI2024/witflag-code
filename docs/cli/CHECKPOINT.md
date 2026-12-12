# Checkpoint — 2026-12-12 (session 3, LOT-05)

Dépôt : ABDELHADI2024/witflag-code · Branche : `fix/lot-05-security-p0`
(merge sur `main` uniquement sur instruction explicite)
SHA de départ : `d63429a` (`origin/main`, inchangé depuis la session 2).

## LOT-05 Sécurité P0 — réalisé (détail : `LOT-05-SECURITE-P0.md`)

4 P0 confirmés par probes, corrigés, couverts par 5 tests de régression :

1. **Quota** : réservation libérée sur erreur provider
   (`runWithReservation`, `apps/cli/src/quota.mjs`) — avant : fuite
   permanente du quota à chaque échec (100 → 50 mesuré).
2. **Audit provider** : `--audit-db` journalise enfin chaque requête
   (`provider.request` started/returned/failed) pour ask/chat/tui/
   team/code/inspect via `trackedRequest` — avant : aucune base créée.
3. **Refus CLI audités** : `denied` enregistré avant refus de garde pour
   files create/replace/restore, terminal run, git commit/restore
   (parité avec les appels internes).
4. **Sessions** : base invalide → `Invalid session database` générique,
   plus de détails SQLite bruts.

Contrôles vérifiés sans défaut : absence de secret dans toutes les
sorties probées (secret factice unique), vault sans secret en argv,
symlinks/junctions refusés, refus avant effet (agent/gateway/fichiers),
config fail-closed, concurrence quota atomique, env vide des processus
enfants. Détail fichier:ligne dans le rapport LOT-05.

## Validation locale (sur la branche)

- Tests ciblés quota/sessions/CLI (dont les 5 nouveaux) : 16 pass / 0 fail
- `npm test` racine : **486 pass / 5 skipped / 0 fail** (baseline 481 + 5)
- Workspace CLI : **95 pass / 5 skipped / 0 fail**
- Typecheck CLI, doctor, terminal doctor, packaging (198.9 kb) : PASS
- Runner racine : 151 fichiers découverts (CLI toujours incluse)
- Providers live : NOT TESTED (aucun credential dédié) — simulés couverts
- Vault live : NOT TESTED localement (job CI `main` uniquement)

## CI de branche

Push sur `fix/lot-05-security-p0` : les workflows ne se déclenchent
qu'en PR / dispatch sur cette branche. PR #1 de revue (non mergée) :
https://github.com/ABDELHADI2024/witflag-code/pull/1
Sur le commit code `cb6b98f`, les trois runs sont **success** :
- WITFLAG CLI (PR) : https://github.com/ABDELHADI2024/witflag-code/actions/runs/48982048851
- WITFLAG CLI (dispatch) : https://github.com/ABDELHADI2024/witflag-code/actions/runs/48982056687
- Type audit (dispatch) : https://github.com/ABDELHADI2024/witflag-code/actions/runs/48982059305

Commit docs final revérifié par dispatch sur son propre SHA avant le
verdict de session (un fichier ne peut pas contenir le hash du commit
qui le contient).

## Nettoyage / stockage

Clone `T:\Agent code\witflag-code2` : fichiers synchronisés (hash à
vérifier au push). Temporaire C de travail (clone, node_modules,
dist, cache Playwright, probes) supprimé après publication.
État git du clone `T:` toujours BLOCKED (AirLiveDrive) — GitHub fait foi.

## Verdict

**LOT-05 CLÔTURÉ — GO LOT-01** (sous réserve CI verte sur le SHA final,
vérifiée dans le rapport de session).

Prochaine étape : **LOT-01 — contrats providers**.

## Anomalies restantes (hors LOT-05)

- Providers live : NOT TESTED sans credentials dédiés.
- Commandes `github` / `mission` : NOT IMPLEMENTED.
- Packages hors prompt (`che`, `plugins2`, `nvidia`, `collective`…) :
  frontières/doublons toujours à auditer (LOT-01→08).
