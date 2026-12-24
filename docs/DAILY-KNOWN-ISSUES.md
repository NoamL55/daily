# DAILY — problèmes connus et limites

Mis à jour le 24 décembre 2026 (version 2.0.0-beta.1).

## Dépendent d'une action de l'utilisateur

- **Prochains passages de la ligne 8** : nécessitent une clé gratuite Île-de-France Mobilités PRIM à coller dans Réglages → Trajets. Les arrêts sont préremplis depuis les données ouvertes. Sans clé, la page l'indique et n'affiche aucun horaire. Le format exact de la réponse PRIM n'a pas pu être confirmé sans clé : la lecture est défensive.
- **Heure de départ de la maison** : nécessite les temps de marche (Réglages → Trajets). La durée en métro est une estimation (1,6 min par inter-station).
- **Banques d'images Pexels et Unsplash** : désactivées tant qu'aucune clé n'est définie ; testées seulement avec des réponses simulées.
- **Publication du matin** : DAILY n'écrit pas le briefing. Sans dépôt de fichier par ChatGPT dans le dépôt privé, la dernière édition reste affichée, avec sa date.
- **Actions GitHub du dépôt privé** : plus nécessaires. Le contrôle est fait par le site à la lecture, sans minute GitHub.

## Limites des sources gratuites

- **TheSportsDB (clé gratuite)** : un seul match passé et à venir par équipe, pas de compositions, notes ni statistiques détaillées fiables. Les blessés des autres équipes ne viennent que du briefing (`football.teamInjuries`).
- **ESPN (classements complets)** : source publique et gratuite, mais non documentée. Elle peut changer sans prévenir ; DAILY revient alors au classement partiel de TheSportsDB et le signale.
- **Wikimedia** : limite de requêtes stricte (HTTP 429 au-delà de ~4 requêtes parallèles) ; les appels sont groupés et séquentiels. Les entreprises sont parfois illustrées par leur siège : ChatGPT peut préciser `subjects`.
- **MyGES** : les salles ne sont pas toujours publiées ; jeton valable ~6,5 jours sans renouvellement automatique.

## Pas encore fait

- Audit comparatif des fournisseurs de football.
- Rubriques sans vue dédiée dans le menu : « Devoirs » (les devoirs sont dans Tâches).

## Réveil et trajets (0.7.0)

- Une notification web n'est pas un réveil : garder l'alarme du téléphone (`docs/SMART-WAKEUP.md`).
- Les alertes du matin suivent les heures silencieuses. Si le silence dure après le réveil, elles arrivent trop tard.
- Une perturbation n'est prise en compte que si le briefing l'a vérifiée depuis moins de 4 h.
- Apparence synchronisée : un appareil déjà ouvert reprend les changements quand on y revient, pas en direct. Si le même réglage est changé sur deux appareils, le dernier envoyé l'emporte.

## Notifications (0.6.0)

- iPhone : iOS 16.4 ou plus et l'installation sur l'écran d'accueil sont obligatoires.
- Buts du PSG : la source gratuite n'est pas en temps réel, une alerte peut tarder ou manquer.
- Perturbations : lues dans le briefing, donc aussi récentes que lui (moins de 3 h). Pas de surveillance continue sans clé PRIM.
- Si la boucle s'arrête, elle est relancée à l'ouverture de DAILY ou une fois par jour : une alerte peut manquer entre-temps.
- Quota gratuit de Vercel Workflow : consommation réelle à relever après quelques jours.

## Voix, résumés et dépôts (0.8.0)

- **Première écoute** : le son de chaque chapitre est calculé à la demande, il faut donc attendre quelques secondes. Il est ensuite gardé 3 jours.
- **Prononciation** : la voix lit mal certains noms étrangers et sigles.
- **Dictée** : c'est celle du navigateur. Le son est transcrit par Apple ou Google, DAILY ne reçoit que le texte. Sans prise en charge, le micro du clavier reste disponible.
- **Invitation au résumé** : elle suit les heures MyGES. Un cours qui finit plus tôt sans mise à jour MyGES garde l'heure prévue. Elle expire après 3 h.
- **Dépôt privé** : lisible seulement si le jeton GitHub de DAILY a accès à ce dépôt (Contents, Issues et Pull requests en lecture).
- Football : le flux d'ESPN est public mais sans documentation officielle ; s'il change, DAILY retombe sur TheSportsDB (listes plus courtes) et le signale.

## Version 0.12.0

- **Compatibilité matérielle** : théorique, calculée d'après les exigences publiées. Rien n'a été installé ni mesuré. Une exigence inconnue donne « à vérifier ».
- **Vacances scolaires** : calendrier officiel jusqu'au printemps 2028. Une école supérieure peut avoir d'autres dates : la journée est marquée « à confirmer », et un cours MyGES passe toujours avant.
- **Sujets répétés** : la comparaison porte sur les 21 dernières éditions. Deux titres très différents sur le même événement, avec des sources différentes, peuvent passer.
- **Notes modifiées sur deux appareils hors connexion** : le dernier changement l'emporte, l'ancien reste dans l'historique de la fiche.
- **Propres à chaque appareil, volontairement** : brouillon d'un résumé pas encore enregistré, décalage de diffusion d'un match, groupes repliés du menu.
- **Voix** : aucune comparaison à l'oreille n'a été faite.

## Version 2.0.0-beta.1

- **Connecteur non essayé depuis ChatGPT** : le parcours complet a réussi avec le client MCP officiel, pas avec un vrai compte ChatGPT. L'abonnement peut ne pas autoriser les connecteurs personnalisés, et une tâche programmée peut attendre une approbation avant d'écrire. Le canal GitHub reste donc en service.
- **Tests chargés** : lancées à deux, les suites de bout en bout peuvent échouer sur des délais ; rejouer seul le test en cause.
