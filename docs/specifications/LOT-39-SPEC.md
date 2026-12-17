# LOT-39-SPEC — Défilement intelligent (CLI/TUI)

## 1. Exigences (cahier des charges maître, Lot 39)
Barre de défilement verticale réelle, jamais décorative.
- Cliquer sur le curseur, maintenir, glisser haut/bas.
- Cliquer sur la piste.
- Flèches haut/bas.
- Page Up / Page Down.
- Molette.
- Revenir au début (/top) et à la dernière réponse (/bottom).
- Défilement précis et continu.
- Lire les anciennes réponses pendant le streaming sans retour forcé en bas (follow suspendu).
- Zones de défilement indépendantes pour réponses, tâches, logs, blocs de code.
- Support souris terminal compatible + fallback clavier.
- Recalcul au redimensionnement.

## 2. Objectif utilisateur
Permettre à l'utilisateur de lire l'historique des réponses pendant qu'un agent stream une nouvelle réponse, sans être ramené automatiquement en bas.

## 3. Architecture
- `apps/cli/src/scroll.mjs` : `clampOffset`, `scrollbarGeometry`, `offsetForTrackRow`, `isAtBottom`, `parseSgrMouse` (fonctions pures, testables).
- `apps/cli/src/interface.mjs` : intégration du rendu fenêtré, scrollbar proportionnelle, SGR mouse reporting (1000/1002/1006), PgUp/PgDn, /top, /bottom, état followBottom.

## 4. Écrans concernés
- TUI : zone de conversation principale (scrollbar verticale).

## 5. Contrats techniques

### scrollbarGeometry({total, view, offset})
Retourne {track, thumbSize, thumbTop, maxOffset}. Curseur proportionnel au contenu et à la fenêtre.

### offsetForTrackRow(row, {total, view, offset, grabOffset})
Mappe une ligne de piste vers un offset de scroll (clic piste, drag).

### parseSgrMouse(body)
Parse les séquences SGR souris ESC[<b;x;yM (press/motion/wheel) et …m (release).

### États de scroll
- `scrollOffset` : offset absolu (null = follow bottom).
- `followBottom` : suivi automatique des nouvelles réponses, suspendu quand l'utilisateur remonte.
- `dragScroll` : état de drag sur le curseur.

## 6. Micro-tâches
| ID | Description | État | Résultat réel |
|---|---|---|---|
| MT-39-01 | Géométrie proportionnelle du curseur | FAIT | scrollbarGeometry |
| MT-39-02 | Molette (SGR 64/65) | FAIT | parseSgrMouse + onData |
| MT-39-03 | Drag du curseur (presser-maintenir-glisser) | FAIT | parseSgrMouse motion + offsetForTrackRow |
| MT-39-04 | Clic sur la piste | FAIT | offsetForTrackRow |
| MT-39-05 | Flèches / PgUp / PgDn | FAIT | onData (PgUp/PgDn) |
| MT-39-06 | /top et /bottom | FAIT | commandes interface |
| MT-39-07 | Follow suspendu hors bas, reprise en bas | FAIT | état followBottom |
| MT-39-08 | Recalcul au resize | FAIT | clampOffset à chaque render |

## 7. Critères d'acceptation
- Glisser le curseur → défilement continu réel.
- Cliquer piste / flèches / molette / clavier → position correcte.
- Lire ancien message pendant streaming → position stable.
- Revenir en bas → reprise du suivi live.
- Redimensionner terminal → layout et scroll adaptés.

## 8. Preuves
- PR #29 : https://github.com/ABDELHADI2024/witflag-code/pull/29
- Tests : clipboard-scroll.test.mjs (9 tests scroll + clipboard) — verts.
