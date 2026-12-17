# WITFLAG CODE — Tracker d'implémentation

Base : `main` @ `e7c4df7`. Voir `WITFLAG-EXISTING-FEATURES-AUDIT.md` pour les preuves.

## Cette PR — Lots 39 + 40 (premier chantier non conforme, dépendances satisfaites)

| Micro-tâche | Lot | Fichiers | Critère | Résultat réel |
|---|---|---|---|---|
| SCR-001→007 scrollbar proportionnelle, molette, drag pressé, clic piste, PgUp/PgDn, Top/Bottom | 39 | `apps/cli/src/scroll.mjs`, `interface.mjs` | Glisser/clic/molette/PgUp déplacent la vue ; curseur proportionnel | FAIT — tests `clipboard-scroll.test.mjs` verts (géométrie unitaire + TTY simulé) |
| SCR-008→010 follow-bottom suspendu hors bas, reprise au retour bas | 39 | `interface.mjs` (render fenêtré) | Lire l'historique pendant le streaming sans retour forcé | FAIT — offset absolu conservé pendant l'ajout de lignes |
| SCR-014 recalcul au resize | 39 | `interface.mjs` | Layout clampé au resize | FAIT — clamp dans `clampOffset` à chaque render |
| CPY-001 bouton sous chaque réponse, copie intégrale de cette seule réponse | 40 | `interface.mjs`, `clipboard.mjs` | `/copy` et clic `[Copy response]` copient le texte complet hors écran | FAIT — test : copie == réponse exacte après scroll en haut |
| CPY-002 Copy code | 40 | `clipboard.mjs` (`extractCodeBlocks`) | `/copy code` = dernier bloc ``` ``` exact | FAIT — test unitaire + TUI |
| CPY-007/008 tâches/conversation | 40 | `/copy conversation` | Action distincte de la copie de réponse | FAIT (conversation) ; tâches : N/A tant que le Task Agent CLI n'existe pas (Lot 07) |
| CPY-013 Copied uniquement après succès réel | 40 | `doCopy` | Échec clipboard → erreur affichée, pas de « Copied ✓ » | FAIT — test TUI dédié |
| CPY-014 raccourci sans conflit Ctrl+C | 40 | Ctrl+Y | Copie dernière réponse indépendamment du scroll | FAIT — test TUI |
| CPY-015/016/017 Windows/Linux/macOS | 40 | `clipboardCommand` clip.exe/pbcopy/wl-copy/xclip | Même contrat, échec explicite si outil absent | FAIT (unitaire) + smoke réel Windows : `clip.exe` → `Get-Clipboard` OK |
| Desktop CPY-001/002 | 40/42 | `apps/desktop/src/main.tsx` | Boutons Copy response/code sous la réponse, `navigator.clipboard` + fallback textarea, erreur si échec | FAIT — build Desktop vert ; test visuel Electron NOT TESTED |
| Desktop SCR (scrollbars natives) | 39/42 | CSS `overflow:auto` existant | Scroll natif accessible | EXISTING — non modifié |

Non inclus (volontaire, traçabilité) : zones de scroll indépendantes
tâches/logs (SCR-012/013 — pas encore de panneau tâches/logs dans le TUI),
scroll horizontal du code (SCR-011), sélection souris texte (CPY-009).
Le terminal garde sa sélection native quand la souris n'est pas capturée
par un clic sur la scrollbar/bouton.

## Mission 2 (17/12/2026) — directive permanente + Lot 07

- Blueprint : section « Protocole permanent de développement, publication et nettoyage local » ajoutée (commit docs séparé, SHA distant vérifié).
- Vérification PRs #19/#21–#29 : toutes ouvertes, CI verte partout ; #22→#28 mergeable clean en chaîne ; #19/#21 mergeable_state=unknown au moment du contrôle. Aucun merge effectué (décision mainteneur requise, travail d'autres agents préservé).

| Micro-tâche | Lot | Fichiers | Critère | Résultat réel |
|---|---|---|---|---|
| Plan Basic/Medium/Thinking validé (graphe, agents, états) | 07 | apps/cli/src/task-agent.mjs | thinking exige microTasks+validation ; cycle/deps inconnus rejetés | FAIT — tests unitaires verts |
| Edit/Add/Delete/Reorder/Regenerate avant confirmation | 07 | idem + interface.mjs (/tasks *) | édition invalide la confirmation | FAIT — tests unitaires + TUI |
| Confirm puis Start/Pause/Resume/Retry/Cancel réels | 07 | createTaskRunner | exécution séquentielle par readyTasks ; pause entre tâches (Ctrl+T live) ; échec bloque les dépendants ; progression = états réels | FAIT — tests runner + TUI (start exécute 2 tâches dans l'ordre) |
| Génération du plan par le provider | 07 | /tasks new (JSON parsé+validé) | plan invalide → erreur, aucun faux plan | FAIT — test thinking rejeté |
| Persistance .witflag/tasks/*.json | 07/17 | saveTaskPlan/loadTaskPlan | round-trip workspace | FAIT — test unitaire |

## Publication

- Branche : `feat/lot39-40-scroll-copy-cli` depuis `main`.
- PR : créée via API GitHub (le `gh` CLI est absent de la machine) si le
  token local a les droits ; sinon URL de création manuelle dans le rapport.
- CI GitHub Actions : à vérifier après push (workflows `witflag-cli.yml` etc.).

## Ordre des chantiers suivants (dépendances d'abord)

1. Re-exécuter/merger la chaîne PR #21→#28 dans l'ordre (modes, sessions durables, MCP multi) — décisions du mainteneur, travail d'autres agents préservé.
2. Lot 07 Task Agent CLI (Basic/Medium/Thinking + actions Edit/Confirm/Add/Delete/Reorder/Start/Pause/Resume/Retry) sur `packages/missions` existant.
3. Lot 02 : mode headless/JSON + codes de sortie documentés.
4. Lot 31 : décider la publication NPM (`private:true` aujourd'hui) — mainteneur.
5. Browser live : `npx playwright install` en CI puis re-tester Lot 15.
