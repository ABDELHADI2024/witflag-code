# WITFLAG CODE — Matrice de tests

Date : 17/12/2026. Machine : Windows x64, Node 24.21.0.

| Suite | Commande | Résultat réel |
|---|---|---|
| Suite complète (avant cette PR) | `npm test` | 558 tests : 536 pass, 17 fail, 5 skipped. 16 fail = Playwright Chromium absent ; 1 fail = MCP live timeout (instable : 537/16 au run 1) |
| Suite complète (avec cette PR) | `npm test` | 567 tests : **546 pass, 16 fail, 5 skipped** — les 16 échecs sont uniquement `browser-integration` (binaire Playwright absent) ; le test MCP live est repassé vert |
| Nouvelle suite scroll/clipboard | `node --test apps/cli/test/clipboard-scroll.test.mjs` (+ suites interface) | 46 pass, 0 fail sur les 4 fichiers interface (dont 9 nouveaux tests) |
| Presse-papiers réel Windows | `copyToClipboard()` via `clip.exe`, relecture `Get-Clipboard -Raw` | OK (texte exact, CRLF OS) |
| Build Desktop | `npm run build` | OK, 37,7 s (warning chunk préexistant) |
| Electron smoke | `npm run test:electron` | NOT TESTED dans cette session |
| Navigateur live (Lot 15) | inclus dans `npm test` | NOT TESTED — binaire Playwright absent |
| Installation vierge / packaging NPM | — | NOT TESTED — paquet `private:true`, non publié |

## Couverture Lot 39/40 ajoutée par cette PR

| ID blueprint | Test | Type |
|---|---|---|
| SCR-001 scrollbar visible proportionnelle | `scrollbarGeometry` unitaire + rendu `█/│` en TUI | Unitaire + intégration TTY |
| SCR-002 molette | SGR 64/65 via TTY simulé | Intégration |
| SCR-003 drag curseur | parsing motion + `offsetForTrackRow(grabOffset)` unitaire ; drag TTY simulé non couvert bout-à-bout | Unitaire (gap assumé) |
| SCR-004/005 flèches/PgUp/PgDn | PgUp TUI ; flèches = historique/diff (existant, inchangé) | Intégration |
| SCR-006/007 Top/Bottom | PgUp répété → `line-01` ; `/top`, `/bottom` | Intégration |
| SCR-008/009/010 suivi live | offset absolu conservé quand `followBottom=false` | Intégration |
| SCR-014 resize | clamp à chaque render (test resize existant toujours vert) | Non-régression |
| CPY-001 copie réponse complète | `/copy` après scroll → texte exact | Intégration |
| CPY-002 copie code | `/copy code`, `extractCodeBlocks` | Unitaire + intégration |
| CPY-013 Copied après succès seul | test échec clipboard : erreur, pas de « Copied ✓ » | Intégration |
| CPY-014 Ctrl+Y ≠ Ctrl+C | test Ctrl+Y | Intégration |
| CPY-015/016/017 OS | clip.exe/pbcopy/wl-copy/xclip (spawn simulé) + smoke réel Windows | Unitaire + réel (Windows) |
| SCR-011/012/013, CPY-009 sélection | zones tâches/logs, scroll horizontal, copie sélection | MISSING (documenté dans le tracker) |
