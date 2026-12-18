# WITFLAG CODE — Release readiness

Date : 17/12/2026. HEAD : `main` @ `e7c4df7` + PR `feat/lot39-40-scroll-copy-cli`.

## Verdict : NOT READY pour une annonce publique

Une CI verte ne suffit pas (mission §23). Preuves manquantes :

- [ ] Publication NPM réelle : `apps/cli/package.json` est `private:true` (0.1.2), aucune release GitHub. `npm install -g @witflag/cli` n'est **pas** vérifié — ne pas l'annoncer.
- [ ] Tests navigateur live : 16 tests en échec faute de binaire Playwright sur cette machine ; statut réel inconnu tant que la CI ne les exécute pas avec le navigateur installé.
- [ ] Test MCP live instable (timeout 10 s observé 1 run sur 2).
- [ ] Chaîne de PRs #21→#28 (modes, sessions durables, MCP marketplace) non mergée : le produit livré reste sans Task Agent CLI ni marketplace MCP.
- [ ] Moteur CLI/Desktop non unifié (Lot 03/§9) : deux implémentations coexistent.
- [ ] Smoke Electron (`test:electron`) non exécuté dans cette session.
- [ ] 16 vulnérabilités npm (13 modérées, 3 élevées) non traitées.

## Ce qui est démontré

- [x] `npm install` propre sur clone frais ; suite de 558 tests exécutée (536 pass).
- [x] Lots 39/40 CLI + copie Desktop livrés avec tests verts et smoke presse-papiers réel sous Windows.
- [x] Build Desktop Vite vert.
- [x] Aucun secret dans le diff ; aucun bouton décoratif ajouté (chaque bouton copie réellement).

## Décisions mainteneur requises avant release

1. Publier `@witflag/cli` (retirer `private`, provenance NPM) ou retarder l'annonce.
2. Merger ou abandonner explicitement la chaîne PR #19, #21–#28.
3. Valider la matrice OS/architecture supportée réelle (Windows x64 prouvé ici ; Linux/macOS/ARM64 : NOT TESTED).
4. Arbitrer les lots BLOCKED : partenariats providers (37), modèle économique (38), quotas gratuits (22) — aucun ne doit être inventé.
