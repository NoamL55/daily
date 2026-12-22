# DAILY — contexte personnel pour le briefing

ChatGPT peut lire un contexte minimal du propriétaire pour écrire un briefing qui parle de sa vraie journée. Deux moyens, tous deux désactivés par défaut.

## 1. Lecture directe

`GET /api/v1/daily-context` avec `Authorization: Bearer <jeton de contexte>`.

- Jeton distinct du jeton de publication : il n'ouvre que `daily-context` et `wake`. Aucune écriture, aucune autre page.
- Création : `npm run secrets:new` en local. L'empreinte va dans la variable Vercel `DAILY_CONTEXT_TOKEN_SHA256`, le jeton dans l'outil qui lit.
- Révocation : vider ou changer la variable, puis redéployer.
- Limite : 30 requêtes par 10 minutes. Le jeton ne passe jamais dans une adresse, un fichier ou un briefing.

## 2. Fichier dans le dépôt privé

Réglages → Horaires et réveil → « Partager mon agenda avec le briefing ». Chaque soir, DAILY remplace `data/contexte.json` dans `daily-data`. Regarder `genereLe` : au-delà de 24 h, le fichier est périmé, ne pas s'en servir comme d'un planning vérifié.

## Contenu

| Champ | Contenu |
| --- | --- |
| `genereLe`, `fraicheur` | Heure de production, état de chaque source (`ok`, `indisponible`) et dernière synchro MyGES |
| `jours` | Type des 7 prochains jours (`presume` : déduit du rythme habituel) |
| `trajets` | Aujourd'hui et demain : début, réveil et départ conseillés. Ce sont des estimations |
| `evenements`, `taches` | Agenda des 7 jours et tâches ouvertes ; `null` = inconnu, pas « rien » |
| `profil` | Lecture directe seulement : contenu et statut de `PROFIL.md` |

Jamais transmis : notes, absences, mails, adresses, stations du trajet, identifiants, jetons.

## PROFIL.md

À la racine de `daily-data`. ChatGPT le rédige à partir des réponses du propriétaire, sans rien inventer. Le propriétaire le relit ; une fois d'accord, la ligne `Validé le AAAA-MM-JJ` est ajoutée. DAILY le lit, ne le crée pas et ne le modifie jamais. Sans cette ligne, le statut est `a-valider`.
