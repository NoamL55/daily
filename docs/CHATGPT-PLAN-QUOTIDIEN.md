# Plan quotidien de mise à jour de DAILY (renvoi)

Ce document a été fusionné dans la référence unique : **`docs/CHATGPT-BRIEFING-GUIDE.md`, partie A** (« Mode opératoire quotidien »). Les étapes 0 à 13, la chronologie, la publication, les actualisations dans la journée et la gestion des erreurs y sont reprises à l'identique, avec les compléments récents (validateur, champs enrichis).

- Le contrôle qualité final s'appuie désormais sur le validateur (`POST /api/v1/validate`, § 25 du guide) et sur `docs/CHATGPT-BRIEFING-CHECKLIST.md`.
- Le gabarit JSON complet d'une journée est remplacé par `docs/CHATGPT-BRIEFING-EXAMPLE.json`, vérifié automatiquement par les tests.
- Point d'entrée pour ChatGPT : `docs/DAILY-CHATGPT-HANDOFF.md`.

Si une tâche planifiée utilise encore ce fichier comme instruction, remplace son contenu par la partie A du guide.
