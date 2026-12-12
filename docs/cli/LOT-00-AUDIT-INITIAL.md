# LOT-00 — Audit initial (2026-12-12, exécuté localement)

Dépôt : https://github.com/ABDELHADI2024/witflag-code — branche `main`
HEAD réel vérifié (`ls-remote`) : `fee7ad110776f5d5414c8a0d1c40b5e386c99b9a`
= checkpoint connu du prompt maître. Environnement : Windows, Node v26.15.0, npm 11.21.3.

## Structure réelle
- `apps/` : `cli`, `desktop` (Electron)
- `packages/` (29) : a11y, agents, artifacts, browser, che, collab, collective, commands,
  compliance, context, contracts, core, evolution, extensions, gateway, governance, i18n,
  integration, marketplace, mcp, missions, native-tools, nvidia, observability, perf,
  persistence, plugins, plugins2, policy, providers, recovery, testing, workflows
  (liste prompt confirmée + packages supplémentaires réels)
- 289 fichiers source JS/TS (apps+packages, hors node_modules), 98 fichiers de test.
- Workflows : `witflag-cli.yml` (Win+Linux, packaging), `witflag-cli-types.yml`,
  `witflag-cli-vault.yml`, `witflag-cli-providers-live.yml`, `lot1.yml`.

## Commandes CLI réelles (`witflag --help`, version 0.1.0)
doctor · memory list|remember|forget · providers list · models list|select|set ·
auth login|logout|status · ask · tui · chat · files list|read|search|propose|create|replace|restore ·
usage summary · git status|diff|log|checkpoint|checkpoints|commit ·
terminal doctor|run · browser inspect · team review|plan · mcp list|call · code · inspect.
Manques vs cible LOT-02 : `sessions`, `quota`, `github`, `mission` dédiés (usage/git partiels).

## Providers réels (`providers list`, 12)
openai (compatible), anthropic (natif), gemini (natif), mistral, deepseek, groq,
openrouter, together, fireworks (compatibles) · ollama, lmstudio (locaux) · xai.
Aucun test live exécuté faute de credentials dans cet environnement → statut
**NOT TESTED (live)** pour les 12, adaptateurs couverts par tests simulés/contrat.

## Exécutions réelles (preuves locales, 2026-12-12)
| Contrôle | Commande | Résultat |
|---|---|---|
| Installation | `npm install` | PASS (exit 0 ; avertissements install-scripts esbuild à surveiller) |
| Tests complets | `npm test` (98 fichiers) | **391 pass / 0 fail / 0 skipped** (après `playwright install chromium`) |
| Typecheck CLI | `tsc --project tsconfig.cli.json` | PASS (exit 0) |
| Doctor | `witflag doctor` / `terminal doctor` | PASS |
| Packaging | `node scripts/package-cli.mjs` | PASS (bundle 194.4 kb) |
| Browser live | `WITFLAG_BROWSER_TEST=1 node --test apps/cli/test/browser-live.test.mjs` | PASS 1/1 (Chromium réel) |
| Providers live | `providers-live.test.mjs` | NOT TESTED (aucun credential disponible) |
| Vault live | `vault-live.test.mjs` | BLOCKED by design hors CI (compte jetable CI requis) |

Tests ignorés par conception : exactement 3 fichiers live gatés par variables
d'environnement (`WITFLAG_BROWSER_TEST`, `WITFLAG_LIVE_PROVIDERS`, `WITFLAG_VAULT_TEST`).
Aucun `skip` dans la suite standard (391 tests, 0 skipped).

## Anomalies / écarts relevés
1. `npm install` signale des install-scripts non approuvés (esbuild) — le packaging
   fonctionne néanmoins localement ; à aligner avec la CI (`--ignore-scripts` côté CI).
2. Explorations symmétriques : `pnpm` absent, npm workspaces uniquement (conforme CI).
3. Packages au-delà du prompt (`che`, `plugins2`, `nvidia`, `collective`…) :
   frontières et doublons potentiels à auditer en LOT-01→08 (pas de suppression sans preuve).
4. Restauration Git : dernier chantier actif (698b4fb + test fee7ad1) = restauration
   mono-fichier gardée ; voir LOT-04 pour l'extension (multi-fichiers, conflits, reprise).

## Verdict LOT-00
Baseline **PASS** : installation, 391 tests, typecheck, doctor, packaging, navigateur réel.
Prochaine étape immédiate : LOT-04 (finaliser restauration/checkpoints Git) puis LOT-05 (sécurité P0).

## Addendum session 2 (2026-12-12) — HEAD `653a617` au démarrage
Reprise depuis `T:\Agent code` (lecteur TeraBox/AirLiveDrive : `node_modules`
imbriqués non supportés → exécution dans un temporaire local supprimé après
push). Baseline reproduite indépendamment : packages **391 pass / 0 fail**,
CLI workspace **87 pass / 5 skipped / 0 fail**, typecheck PASS, doctor PASS.

Corrections livrées dans cette session (voir `CHECKPOINT.md`) :
1. **Faux vert racine corrigé** — `scripts/run-tests.mjs` découvre désormais
   aussi `apps/cli/test/*.test.mjs` (151 fichiers). `npm test` racine :
   **481 pass / 5 skipped / 0 fail** (486 tests). Statut : **PASS**.
2. **Sessions multi-providers** — `sessions.mjs` limitait les providers à
   openai/anthropic/gemini alors que le catalogue en compte 12 ; la validation
   dérive du `providerCatalog`. `openai`/`mistral`/`ollama` testés, provider
   inconnu rejeté. Statut : **PASS** (tests simulés ; aucun live, cf. LOT-01).
3. **LOT-02 partiel** — commande `sessions list --session-db PATH` ajoutée
   (`list()` sans contenu d'historique) ; `--help` documente enfin
   `sessions`, `quota init|status`, `audit list`. Statut : **PARTIAL**
   (`github`/`mission` dédiés toujours absents).

## Matrice de traçabilité (extraits vérifiés)
| Exigence | Statut | Preuve |
|---|---|---|
| Install propre + tests packages | PASS | 391 pass (2 sessions indépendantes) |
| Tests CLI dans le runner racine | PASS | 486 tests racine, 0 fail |
| Typecheck CLI | PASS | `tsc --project tsconfig.cli.json` exit 0 |
| Providers live (12) | NOT TESTED | aucun credential dans l'environnement |
| Vault live | BLOCKED | compte jetable CI requis, par conception |
| Browser live | PASS | Chromium réel 1/1 (session précédente) |
| Sessions cross-provider | PASS | test mistral/ollama + rejet inconnu |
| Commandes sessions/quota/audit | PARTIAL | câblées + testées ; help à jour |
| Commandes github/mission | NOT IMPLEMENTED | aucune entrée CLI (vérifié `--help`) |
