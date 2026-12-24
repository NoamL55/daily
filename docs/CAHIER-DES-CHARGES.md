# DAILY — cahier des charges

Version 2.0, 24 décembre 2026. Décrit l'application 2.0.0-beta.1 et la suite du travail.

**État** : ✅ fait et vérifié · 🟡 fait, à confirmer en usage réel · 🔒 fait, attend une action du propriétaire · ⬜ à faire

## 1. But

DAILY est le journal intelligent d'une seule personne, son propriétaire. Il répond chaque matin, en moins de deux minutes, à trois questions :

1. Qu'est-ce que je dois faire aujourd'hui, et quand partir ?
2. Qu'est-ce qui s'est passé d'important pour moi ?
3. Où en sont mes études et mes projets ?

Dans la journée, il prévient au bon moment et garde ce que le propriétaire veut retenir.

**DAILY n'est pas** un réseau social, un service à plusieurs utilisateurs, un réveil fiable à lui seul, ni un site de diffusion de matchs.

## 2. Règles non négociables

| Règle | Conséquence |
| --- | --- |
| 0 € par mois | Services gratuits uniquement, aucun abonnement sans accord |
| Rien d'inventé | Une donnée absente est affichée absente, avec sa source et son heure de vérification |
| Code public, données privées | Aucune adresse, aucun nom, trajet, employeur, établissement ou secret dans le dépôt public |
| Identifiants protégés | MyGES en lecture seule, mot de passe jamais transmis à une IA ni enregistré dans GitHub |
| Rien ne se perd | Une mise à jour partielle n'efface jamais une édition ni une donnée saisie |
| Droits respectés | Images sous licence libre avec crédit, vidéos officielles, aucun contournement de protection |
| Projets protégés | Dépôts des projets lus, jamais modifiés |

## 3. Qui fait quoi

| Acteur | Rôle |
| --- | --- |
| ChatGPT | Rédige et publie le briefing avant 8 h 50, puis ses mises à jour |
| DAILY | Affiche, contrôle, complète avec ses propres données, notifie |
| Propriétaire | Tâches, réglages, résumés de cours, décisions sur les propositions |

Si ChatGPT ne publie pas, DAILY reste utile : agenda, école, météo, football et tâches continuent. L'absence du briefing est signalée et l'édition de la veille est présentée comme telle.

## 4. Fonctions attendues

### 4.1 Accueil
- ✅ Ma journée d'abord : planning, réveil et départ, météo et tenue, mails, actions prioritaires, puis les nouvelles et les découvertes.
- ✅ Résumé du briefing où chaque élément ouvre sa page.
- ✅ Ordre, taille et visibilité des blocs, communs à tous les appareils, avec retour à l'origine.
- ✅ Moins de zones vides : une carte sans contenu utile se réduit à une ligne.

### 4.2 Briefing
- ✅ Actualités monde, France, Paris, tech, cybersécurité, jeux vidéo, PSG, motivation, anecdote.
- ✅ Contrôle avant publication : doublons, dates, sources, secrets, rubriques effacées.
- 🔒 Ton personnel, d'après `PROFIL.md` validé par le propriétaire.
- ✅ Une édition imparfaite s'affiche sans l'élément mal rempli, qui est signalé.
- ✅ Un sujet déjà publié ne revient qu'avec une évolution expliquée.
- ✅ Archives, recherche, comparaison d'éditions. Favoris communs à tous les appareils.
- 🔒 Publication directe par le connecteur ChatGPT, sans commit, avec preuve d'affichage : attend la connexion du propriétaire et un essai réel. Le canal GitHub reste en service d'ici là.
- ✅ Administration : dernière synchronisation, erreurs, copies en attente, accès de ChatGPT.
- 🔒 Publication quotidienne : attend plusieurs jours de publications réelles par ChatGPT.

### 4.3 Écoute
- 🟡 Briefing lu par une voix française, chapitre par chapitre, texte suivi, vitesse réglable, écran verrouillé.
- ✅ Son calculé par DAILY : aucun texte envoyé à un service vocal.
- 🟡 Images, titre et phrase synchronisés avec le son, plein écran, audio seul. À confirmer sur iPhone.
- 🔒 Voix plus chaleureuse : attend le choix du propriétaire après écoute.

### 4.4 Agenda et tâches
- ✅ Une seule source pour l'accueil, le planning et l'agenda.
- ✅ Tâches avec saisie naturelle, priorité, étapes, échéance, Kanban et rappels.

### 4.5 École
- ✅ Emploi du temps, notes présentées comme dans MyGES, moyennes, absences, supports, projets. Cours repliés au départ.
- 🟡 Fin de cours : une seule notification par matière, même coupée en plusieurs séances. Elle ouvre un résumé avec titre, à écrire ou à dicter.
- 🟡 Historique des changements d'horaire, de salle et de professeur.

### 4.6 Trajets et réveil
- ✅ Trajets, marges et rythme réglables dans l'application.
- ✅ Travail, école, vacances officielles, fériés et rendez-vous distingués.
- 🔒 Heure de réveil et de départ : attend les temps de marche.
- 🔒 Trois prochains métros par sens : attend la clé gratuite Île-de-France Mobilités.

### 4.7 Sport
- ✅ PSG et grands championnats, classements complets, historique de la saison.
- 🟡 Centre de match et alertes de but, dans la limite de la source gratuite, qui n'est pas en temps réel.
- ✅ Fournisseurs gratuits comparés ; compositions et statistiques des matchs joués.

### 4.8 Projets
- ✅ DARS et Le Dernier Soleil : propositions du jour, bibliothèque personnelle, archives et rejets ; notes, priorité, suivi, comparaison et export.
- ✅ Profil privé des appareils et compatibilité théorique de chaque fiche.
- 🔒 Activité du dépôt : commits, branches, demandes ouvertes, documents. Attend l'accès en lecture.
- ✅ Le Dernier Soleil : 17 rubriques et galerie d'inspirations. DARS : 12 catégories de veille.

### 4.9 Notifications
- ✅ Fenêtre par-dessus la page, historique, lu et non lu synchronisés, appareils, heures silencieuses, mode Chabbat.
- ✅ Contenu précis : ancienne et nouvelle valeur, heure, lieu, note, titre.
- ✅ Un événement ne donne jamais deux alertes. DAILY distingue « envoyée » et « reçue ».

### 4.10 Apparence
- ✅ Style Liquid Glass, thèmes, couleurs, fonds et photo personnelle, clair et sombre.
- 🟡 Apparence synchronisée entre les appareils ; la photo seulement sur demande. Testé avec deux navigateurs, à confirmer sur iPhone.

## 5. Exigences techniques

| Sujet | Exigence | État |
| --- | --- | --- |
| Écrans | De 375 à 2560 px : aucun texte coupé, superposé ou hors de l'écran | ✅ |
| iPhone | Installable, sans bande noire, zones tactiles confortables | 🟡 |
| Accessibilité | Clavier, contrastes, animations réduites respectées | 🟡 |
| Sécurité | Connexion obligatoire, routes privées contrôlées côté serveur, secrets chiffrés | ✅ |
| Rapidité | Pages principales servies en moins de 2 s. Mesuré le 22 décembre : 0,2 à 0,6 s en usage courant, environ 2 s pour la première ouverture après une pause | ✅ |
| Hors connexion | Dernier briefing, agenda et tâches lisibles sans réseau | 🟡 testé dans Chromium, à confirmer sur iPhone |
| Pannes | Un fournisseur en panne ne bloque jamais une page | ✅ |

Technique : Next.js sur Vercel, base Neon, données éditoriales dans un dépôt GitHub privé. Détail dans `DAILY-ARCHITECTURE.md`.

## 6. Suite du travail

### Lot 1 — Faire vivre l'existant
Débloquer ce qui attend le propriétaire (partie 7), puis suivre une semaine réelle.
**Terminé quand** : 5 briefings publiés à l'heure sur 5 jours, un résumé dicté depuis l'iPhone, une heure de départ juste sur un vrai trajet.

### Lot 2 — Rapidité ✅ (0.8.1)
Accueil, agenda et école servis en moins de 0,5 s sur 10 mesures de suite. Le premier affichage après un réveil du serveur est passé de 6 s à 1,4 s.

### Lot 3 — Hors connexion ✅ (0.9.0, à confirmer sur iPhone)
**Terminé quand** : en mode avion, le dernier briefing, l'agenda de la semaine et les tâches s'ouvrent, avec l'heure des données.

### Lot 4 — Accueil plus dense ✅ (0.9.0)
**Terminé quand** : aucune carte vide n'occupe plus d'une ligne sur téléphone.

### Lot 5 — Sport et Le Dernier Soleil ✅ (0.10.0)
Fournisseur choisi : flux public d'ESPN, gratuit et sans clé, saisons complètes avec buts, compositions et statistiques. Écartés : football-data.org (offre gratuite sans compositions ni direct) et API-Football (100 appels par jour). Limite : flux sans documentation officielle, TheSportsDB reste en secours.
Le Dernier Soleil : 7 rubriques, reprises de la liste de sujets de veille, et une galerie d'images libres avec auteur et licence.
**Terminé quand** : le comparatif est écrit avec ses limites gratuites, et chaque rubrique contient au moins une fiche sourcée.

### Lot 6 — Apparence commune ✅ (0.11.0, à confirmer sur iPhone)
**Terminé quand** : un réglage changé sur un appareil apparaît sur l'autre, sans perdre un changement fait hors connexion ni envoyer une photo sans accord.

### Lot 7 — Vers la 1.0 🟡 (0.12.0)
Publication fiable, sujets renouvelés, bibliothèques, appareils, écoute en images et accueil centré sur la journée.
**Terminé quand** : plusieurs matins de suite publiés par ChatGPT sans intervention. La version 1.0 attend cette preuve.

## 7. Actions du propriétaire

1. Répondre aux questions de ChatGPT pour créer `PROFIL.md`, puis le valider.
2. Donner `docs/PUBLIER.md` à la tâche de 8 h de ChatGPT et vérifier qu'elle peut écrire dans le dépôt privé.
3. Saisir les temps de marche, puis la clé gratuite Île-de-France Mobilités.
4. Activer « Partager mon agenda avec le briefing ».
5. Ouvrir le dépôt du projet au jeton GitHub de DAILY, en lecture seule.
6. Essayer sur iPhone la dictée, l'écoute écran verrouillé, le mode avion et l'apparence commune.
7. Écouter les voix candidates et choisir. La facturation GitHub n'est plus bloquante : le site contrôle lui-même les fichiers.

## 8. Recette

Une fonction est livrée seulement si :

- elle a été essayée dans l'application, pas seulement dans le code ;
- les tests, le contrôle des types et la construction du site passent ;
- elle a été vue sur téléphone et sur ordinateur ;
- elle a été vérifiée sur le site en ligne après publication ;
- ses limites sont écrites dans `DAILY-KNOWN-ISSUES.md`.

## 9. Risques

| Risque | Réponse prévue |
| --- | --- |
| Une source gratuite change ou ferme | Source de secours ou dernière donnée connue, datée |
| Quota gratuit dépassé | Consommation surveillée, cadence réduite, aucun passage payant |
| Session MyGES expirée | Alerte de reconnexion, dernières données conservées |
| Briefing non publié | Signalé, le reste de DAILY continue |
| Alerte en retard | Retard mesuré et affiché ; l'alarme du téléphone reste la référence |
