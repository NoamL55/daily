# DAILY — feuille de route et checklist

Checklist exhaustive du cahier des charges « 18 phases » (décembre 2026).
Ce fichier sert aussi de point de reprise : si une session s'interrompt, repartir d'ici.

Légende : `[ ]` à faire · `[~]` en cours · `[x]` terminé et vérifié · `[!]` bloqué · `[-]` non applicable (avec justification).
Une fonctionnalité n'est cochée `[x]` que si elle marche réellement, pas si seule son interface existe.

## Ordre de priorité

- P0 : images dynamiques, cohérence des données, confidentialité, publication des briefings, corrections de l'audit.
- P1 : accueil, navigation, mobile, MyGES, agenda, tâches, notifications.
- P2 : PSG, football, transports, graphiques, DARS, Le Dernier Soleil.
- P3 : personnalisation avancée, animations, hors connexion, finitions.

## Phase 1 — Audit et corrections

- [x] 1. Dernier résultat PSG du fournisseur ≠ dernier match du briefing
- [x] 2. Planning et agenda différents pour une même journée
- [x] 3. Mails « inexistants » sans vérification réelle
- [~] 4. Articles sans photographie — sujets introuvables sous licence libre : présentation sans photo
- [ ] 5. Statistiques et événements sportifs incomplets (dépend du fournisseur, voir phase 6)
- [x] 6. Actualités MyGES anciennes, entités HTML mal affichées
- [x] 7. Rappels envoyés pour de vrai (0.6.0, `docs/DAILY-NOTIFICATIONS.md`)
- [x] 8. Menu latéral trop long
- [ ] 9. Cartes trop grandes pour peu d'informations
- [x] 10. Sources et dates de vérification non systématiques
- [x] 11. Cohérence briefing / planning / services
- [x] Système commun d'état des données (Vérifié, Synchronisé, Partiel, Non vérifié, Indisponible, En erreur, Ancien)

## Phase 2 — Moteur d'images (priorité absolue)

- [x] Intégrer la branche `codex/illustrations-contextuelles`
- [x] A. Sélection par titre, résumé, catégorie, mots-clés, entités
- [~] B. Hiérarchie des sources (briefing > officiel > API spécialisée > Commons > banques > local > thème > sans photo) — banques externes désactivées sans clé
- [x] C. Comportements attendus (Dembélé, transfert, OpenAI, AMD, GTA VI, cyberattaque, Unreal Engine, Paris)
- [x] D. Anti-répétition (édition, 30 jours, stabilité)
- [x] E. Performance (cache persistant, dédoublonnage, délais, nouvelle tentative, échec court)
- [~] F. Expérience (galerie, plein écran, tactile, crédit, texte alternatif, cadrage) — galerie codée, pas encore vue avec un vrai article à plusieurs images
- [~] G. Images contextuelles (météo, soleil, football, jeux, tech, projets) — fonction prête, pas encore branchée sur les cartes

## Phase 3 — Accueil

- [x] Résumé du briefing cliquable (livré en version 0.4)
- [ ] Ordre complet des 19 blocs selon les données disponibles
- [ ] Réduction des grandes zones vides, densité
- [ ] Mode personnalisation (déplacer, masquer, taille, épingler, restaurer, synchro entre appareils, disposition mobile)

## Phase 4 — Navigation et mobile

- [x] Menu en groupes repliables
- [x] Barre inférieure mobile (Accueil, Agenda, Actualités, Sport, Plus) + ajout rapide de tâche
- [x] Recherche toujours accessible
- [~] PWA installable, hors connexion pour les pages déjà consultées — testé en unitaire, pas sur un vrai iPhone

## Phase 5 — Briefing et ChatGPT

- [x] Schéma : galeries, graphiques, tableaux, vidéos, statistiques, liens, fiabilité, actions, entités
- [x] Guide, checklist, exemple, schéma, guide des images
- [x] Validateur avant publication (manquants, incohérences, doublons, sources, dates, blagues déjà utilisées)
- [x] Une mise à jour partielle n'efface jamais une édition

## Phase 6 — PSG et football

- [x] Ligue 1, Premier League, Bundesliga, Liga, Serie A, Ligue des champions, Ligue Europa
- [ ] Ligue 2, Ligue Conférence, Coupe de France
- [~] Match Center (selon couverture du fournisseur gratuit : voir DAILY-INTEGRATIONS.md)
- [~] Notifications de match : codées et testées en simulation, à vérifier sur un vrai match
- [x] Historique par saison, conservation en base
- [x] Rumeurs et niveaux de confirmation des transferts
- [ ] Audit comparatif des fournisseurs (TheSportsDB, API-Football, football-data.org…)

## Phase 7 — MyGES

- [x] Connexion, emploi du temps, notes, supports, projets (vérifié en production)
- [~] Notifications de changement de salle, campus, nouveau cours, note, support : codées et testées en simulation, à vérifier sur un vrai changement
- [ ] Historique des modifications
- [x] Ajouter un devoir depuis un cours
- [x] Résumé de chaque cours
- [x] Simulateur de moyennes (blocs, trimestres, pondérations)

## Phase 8 — Agenda et tâches

- [x] Source unique pour planning, agenda et accueil
- [x] Rythme configurable (lundi–mercredi travail, jeudi–vendredi école) et exceptions
- [x] Tâches : annulation, priorités, sous-tâches, notes, liens, durée, Kanban, glisser-déposer, saisie naturelle

## Phase 9 — Météo et transports

- [x] Météo horaire, 7 jours, ressenti, pluie, vent, lever/coucher
- [x] Ligne 8 dans les deux sens
- [!] Prochains passages en temps réel (Île-de-France Mobilités PRIM, clé gratuite à créer) — codé, bloqué tant que la clé et les identifiants d'arrêt manquent
- [!] Heure de départ de la maison selon l'heure d'arrivée au travail — codé, bloqué tant que les temps de marche ne sont pas renseignés

## Phase 10 — DARS

- [x] Propositions du jour, garder ou archiver
- [ ] Commits, branches, audits, coordination, idées personnelles
- [-] Métriques du serveur : pas de connexion sécurisée au serveur pour l'instant ; aucune métrique inventée

## Phase 11 — Le Dernier Soleil

- [x] Propositions du jour, garder ou archiver
- [ ] Rubriques par technologie (Unreal Engine, éclairage, animation…), galerie d'inspirations

## Phase 12 — Notifications

- [x] Centre de notifications, préférences, horaires silencieux, mode Chabbat, Web Push
- [ ] Réception vérifiée sur un vrai iPhone, application fermée et écran verrouillé (procédure dans `docs/DAILY-NOTIFICATIONS.md`)

## Phase 13 — Archives et recherche

- [x] Calendrier avec points bleus
- [ ] Recherche par personnalité, projet ; comparaison d'éditions ; historique des modifications

## Phase 14 — Graphiques

- [x] Météo, notes (existants)
- [ ] Classement PSG, statistiques de match, charge de travail, activité GitHub

## Phase 15 — Alimentation

- [x] Météo, football et MyGES indépendants du briefing
- [x] Page de diagnostic des intégrations

## Phase 16 — Qualité et confidentialité

- [x] Authentification, routes privées côté serveur, secrets hors dépôt, données personnelles en variables Vercel
- [x] Journal des appels aux fournisseurs sans données personnelles

## Phase 17 — Tests

- [x] Rapport : voir DAILY-TEST-REPORT.md

## Phase 18 — Documentation

- [x] ROADMAP, CHANGELOG, ARCHITECTURE, INTEGRATIONS, IMAGE-ENGINE, TEST-REPORT, KNOWN-ISSUES, CHATGPT-HANDOFF
