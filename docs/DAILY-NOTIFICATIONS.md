# DAILY — notifications

## Fonctionnement

1. **Boucle durable** (`src/workflows/notifications.ts`, Vercel Workflow) : un passage, puis un sommeil jusqu'au prochain réveil utile. Elle ne dépend d'aucun onglet ouvert et survit aux redémarrages.
2. **Passage** (`src/lib/notifications/scheduler.ts`) : cherche ce qui est dû ou nouveau (briefing, rappels, MyGES, PSG, transports, GitHub).
3. **Enregistrement** : chaque événement a une clé unique en base. Le même événement ne peut donc être annoncé qu'une fois, même avec deux passages simultanés.
4. **File d'envoi** (`dispatch.ts`) : silence et Chabbat, puis envoi à chaque appareil. En cas de panne passagère : nouveaux essais après 1, 5, 15 et 60 minutes. Un abonnement expiré est supprimé.
5. **Réception** : l'appareil confirme lui-même l'arrivée. DAILY distingue toujours « envoyée » et « reçue ».

Modifier une tâche, un réglage ou publier un briefing par l'API réveille la boucle tout de suite. Les rappels sont recalculés à partir des tâches actuelles : une tâche déplacée ou supprimée ne laisse pas d'ancien rappel.

## Audit de faisabilité et coût (0 €)

| Solution | Limite gratuite | Décision |
| --- | --- | --- |
| Vercel Cron (Hobby) | une fois par jour, dans l'heure | filet de sécurité seulement (`/api/cron/notifications`) |
| GitHub Actions planifiées | 5 min au mieux, retards et oublis, coupées après 60 jours | écartées |
| cron-job.org | chaque minute, mais compte externe à créer | solution de repli |
| Vercel Workflow (Hobby) | 50 000 événements par mois | retenue |
| Neon (gratuit) | 100 heures de calcul par mois, veille après 5 min | la base n'est réveillée que si quelque chose est dû |
| Web Push (VAPID) | gratuit, sans intermédiaire | retenu |

Consommation estimée : 50 à 100 passages par jour, environ 6 événements chacun, soit 9 000 à 18 000 événements par mois. C'est un calcul, à comparer au tableau de bord Vercel après quelques jours. Vercel ne documente pas ce qui se passe au-delà du quota gratuit : si la boucle s'arrête, la page Réglages → Notifications l'affiche « En retard ».

## Rythme de surveillance

| Source | Rythme |
| --- | --- |
| Rappels (tâches, rendez-vous, devoirs) | réveil à l'heure exacte du rappel |
| Briefing | toutes les 5 min de 7 h à 12 h tant qu'il manque, sinon toutes les 30 min jusqu'à 22 h |
| MyGES | toutes les 2 h en journée, 8 h la nuit |
| PSG | toutes les 3 min pendant le match, 15 min dans l'heure qui précède |
| Fin de cours | à la fin de la dernière séance d'une même matière |
| GitHub (dépôts suivis) | toutes les 3 h |
| Transports | à chaque nouvelle édition ou actualisation du briefing |
| Réveil et départ | à l'heure du point du soir, puis 90, 60, 30 et 15 min avant le départ (`docs/SMART-WAKEUP.md`) |

Aucune précision à la minute n'est promise : le service push, le réseau et l'économie d'énergie du téléphone ajoutent un délai. Le retard réellement mesuré est affiché dans Réglages → Notifications.

## Règles

- **Première lecture** de MyGES, de GitHub ou du briefing : l'existant est mémorisé, jamais annoncé.
- **Briefing** : une alerte par édition valide. Une édition invalide ou en brouillon n'en déclenche aucune, une actualisation non plus.
- **Heures silencieuses et Chabbat** : rien ne part. À la fin, une seule alerte résume ce qui reste utile. Une alerte envoyée juste avant expire au début de la période.
- **Chabbat** : horaires Hebcal pour Paris, gardés 4 semaines à l'avance. S'ils manquent, la page dit que la suspension n'est pas garantie.
- **Écran verrouillé** : école, tâches, rendez-vous, devoirs et projets affichent un texte neutre, sauf réglage contraire.
- **PSG** : TheSportsDB gratuit n'est pas en temps réel. Un but peut arriver en retard, ou jamais si la source ne le publie pas. Un but retiré est annoncé « But annulé, score corrigé ».
- **Déconnexion** : l'appareil est retiré et ne reçoit plus rien.

## Confidentialité

Les adresses push et la clé privée VAPID sont chiffrées en base (AES-256-GCM) et ne sortent jamais de l'API. Les clés VAPID sont créées automatiquement au premier usage. Seuls les services Apple, Google, Mozilla et Microsoft sont acceptés. Le contenu des messages est chiffré de bout en bout par Web Push.

## Vérifier sur iPhone (iOS 16.4 ou plus)

1. Safari → DAILY → **Partager** → **Sur l'écran d'accueil** → **Ajouter**.
2. Ouvrir DAILY depuis la nouvelle icône, se connecter, puis Réglages → Notifications.
3. **Activer sur cet appareil** → **Autoriser**.
4. **Envoyer un test** : la page doit afficher « Reçue par l'appareil ».
5. **Test dans 1 minute** : fermer DAILY, verrouiller le téléphone, attendre l'alerte.
6. Rouvrir DAILY → cloche : le test doit indiquer « Reçue sur l'appareil ».
7. Régler les heures silencieuses sur l'heure actuelle, puis refaire un test : DAILY doit refuser l'envoi.

## Tester en local

`npx next build`, puis `npx playwright test -c playwright.notifications.config.ts` : vraie boucle, base temporaire, vraie réception dans Chrome (Google Chrome doit être installé). Hors production, la boucle reste arrêtée sauf si `DAILY_LOCAL_SCHEDULER=1`.

## Contenu et fin de cours (0.8.0)

- Chaque alerte dit ce qui a changé, avec l'ancienne et la nouvelle valeur quand elles sont connues. Une donnée absente n'est jamais remplacée par une supposition.
- Le contenu complet s'affiche par défaut sur l'écran verrouillé, notes et mails compris. Réglages → Notifications permet de revenir au contenu discret.
- **Fin de cours** (`src/lib/notifications/details.ts`, `src/lib/school/blocks.ts`) : les séances d'une même matière qui se suivent à moins de 90 minutes sont réunies. De 9 h 30 à 13 h, une seule invitation part à 13 h. Elle ouvre le formulaire du cours et n'est pas envoyée si le résumé existe déjà.
