# DAILY — feuille de route et checklist

Checklist exhaustive du cahier des charges « 18 phases » (décembre 2026).
Ce fichier sert aussi de point de reprise : si une session s'interrompt, repartir d'ici.

Légende : `[ ]` non commencé · `[~]` partiel, ou codé mais pas encore vérifié en réel · `[x]` terminé et vérifié · `[!]` bloqué · `[-]` reporté ou non applicable (avec justification).
Une fonctionnalité n'est cochée `[x]` que si elle marche réellement, pas si seule son interface existe.

## Ordre de priorité

- P0 : images dynamiques, cohérence des données, confidentialité, publication des briefings, corrections de l'audit.
- P1 : accueil, navigation, mobile, MyGES, agenda, tâches, notifications.
- P2 : PSG, football, transports, graphiques, DARS, Le Dernier Soleil.
- P3 : personnalisation avancée, animations, hors connexion, finitions.

## Assistant personnel — état au 22 décembre 2026 (0.8.0)

P0
- [x] Audit, fenêtre de notifications, réglages d'apparence réparés
- [~] Contexte en lecture seule pour ChatGPT : testé en local, attend la création du jeton ou l'activation du partage
- [!] `PROFIL.md` : lu par DAILY, attend les réponses du propriétaire
- [~] Ton éditorial : guide et contrôles prêts, à juger sur les prochaines éditions

P1
- [x] Trajets réglables dans l'application, trajets personnalisés
- [~] Réveil, départ, retour, « Je pars maintenant » : testés avec des données fictives, attendent les temps de marche
- [!] Trois prochains métros réels par sens : attend la clé gratuite Île-de-France Mobilités
- [~] Point du soir et recalcul du matin : testés en base locale, à confirmer sur une vraie journée
- [~] Page d'historique des changements MyGES : testée avec des cours fictifs, attend un vrai changement
- [~] Résumé à la fin de chaque cours, écrit ou dicté : testé avec des cours fictifs, dictée réelle à confirmer sur iPhone
- [x] Notifications détaillées

P2
- [~] DAILY Vocal : voix comparées, lecteur testé dans Chrome ; écoute écran verrouillé à confirmer sur iPhone

P3
- [~] Match Center · [~] espaces DARS et Le Dernier Soleil (dépôt : attend l'accès en lecture) · [x] accueil personnalisable · [~] graphiques · [x] recherche élargie aux projets et aux cours

P4
- [~] Essais sur un vrai iPhone · [x] hors connexion complet · [x] optimisation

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
- [x] Mode personnalisation (déplacer, masquer, taille, restaurer, commun aux appareils)

## Phase 4 — Navigation et mobile

- [x] Menu en groupes repliables
- [x] Barre inférieure mobile (Accueil, Agenda, Actualités, Sport, Plus) + ajout rapide de tâche
- [x] Recherche toujours accessible
- [~] PWA installable, hors connexion avec pages gardées d'avance — testé dans Chromium, pas sur un vrai iPhone

## Phase 5 — Briefing et ChatGPT

- [x] Schéma : galeries, graphiques, tableaux, vidéos, statistiques, liens, fiabilité, actions, entités
- [x] Guide, checklist, exemple, schéma, guide des images
- [x] Validateur avant publication (manquants, incohérences, doublons, sources, dates, blagues déjà utilisées)
- [x] Une mise à jour partielle n'efface jamais une édition

## Phase 6 — PSG et football

- [x] Ligue 1, Premier League, Bundesliga, Liga, Serie A, Ligue des champions, Ligue Europa
- [x] Classements complets : 8 compétitions ; saisons complètes et détail des matchs ; 6 coupes et trophées
- [x] Coupe de France
- [~] Match Center (selon couverture du fournisseur gratuit : voir DAILY-INTEGRATIONS.md)
- [~] Notifications de match : codées et testées en simulation, à vérifier sur un vrai match
- [x] Historique par saison, conservation en base
- [x] Rumeurs et niveaux de confirmation des transferts
- [ ] Audit comparatif des fournisseurs (TheSportsDB, API-Football, football-data.org…)

## Phase 7 — MyGES

- [x] Connexion, emploi du temps, notes, supports, projets (vérifié en production)
- [~] Notifications de changement de salle, campus, nouveau cours, note, support : codées et testées en simulation, à vérifier sur un vrai changement
- [~] Historique des modifications (page « Changements »)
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
- [!] Prochains passages en temps réel (Île-de-France Mobilités PRIM, clé gratuite à créer) — codé, arrêts préremplis, bloqué tant que la clé manque
- [!] Heure de départ de la maison selon l'heure d'arrivée au travail — codé, bloqué tant que les temps de marche ne sont pas renseignés

## Phase 10 — DARS

- [x] Propositions du jour, garder ou archiver
- [~] Commits, branches, audits et documents : codés, attendent l'accès en lecture au dépôt
- [-] Métriques du serveur : pas de connexion sécurisée au serveur pour l'instant ; aucune métrique inventée

## Phase 11 — Le Dernier Soleil

- [x] Propositions du jour, garder ou archiver
- [x] Rubriques par technologie (moteurs, rendu, gameplay, animation, narration, audio, assets), galerie d'inspirations

## Phase 12 — Notifications

- [x] Centre de notifications, préférences, horaires silencieux, mode Chabbat, Web Push
- [x] Réception vérifiée sur un vrai iPhone, écran verrouillé (procédure dans `docs/DAILY-NOTIFICATIONS.md`)

## Phase 13 — Archives et recherche

- [x] Calendrier avec points bleus
- [x] Recherche par projet, comparaison d'éditions

## Phase 14 — Graphiques

- [x] Météo, notes (existants)
- [~] Points et buts du PSG, charge de travail, activité GitHub ; statistiques de match non fournies par la source gratuite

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
