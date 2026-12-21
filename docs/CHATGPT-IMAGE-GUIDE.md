# Guide des images pour ChatGPT

DAILY illustre lui-même les articles sans image grâce à son moteur (voir `docs/DAILY-IMAGE-ENGINE.md`).
Ton rôle : l'aider à choisir **le bon sujet**, et fournir une image seulement quand tu es sûr de son
droit de réutilisation. Tous ces champs sont facultatifs ; les anciens briefings restent valides.

## Ordre de priorité appliqué par le site

1. `cover` que tu fournis (toujours gardée) ;
2. `illustration` que tu indiques ;
3. sujet exact déduit du titre / de `subjects` ;
4. thème, puis image par défaut de la rubrique ;
5. aucune image (présentation sans photo).

## 1. `cover` : uniquement une image dont la licence permet la réutilisation

```json
"cover": {
  "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/…/1280px-Fichier.jpg",
  "alt": "Ousmane Dembélé à l'échauffement",
  "caption": "Photo d'archive (2024).",
  "credit": "Nom de l'auteur",
  "license": "CC BY-SA 4.0",
  "source": "https://commons.wikimedia.org/wiki/File:Fichier.jpg",
  "kind": "photo",
  "focus": "face"
}
```

- `kind` : `photo` (photo de l'événement), `illustration` (montre le sujet, pas l'événement), `official`
  (visuel d'un kit presse officiel), `screenshot` (capture officielle), `logo`.
- `focus` : `face` pour un portrait (cadrage sur le visage), `top`, `bottom` ou `center`.
- `credit`, `license` et `source` sont **obligatoires dans les faits** pour toute image sous licence.

## 2. `illustration` : laisse le site trouver l'image (recommandé)

```json
"illustration": { "wikipedia": "fr:Ousmane Dembélé" }
"illustration": { "commons": "File:Parc des Princes 2019.jpg" }
```

Le site reprend l'image principale de la page (ou le fichier), vérifie sa licence libre sur Commons,
reprend l'auteur et la licence, et la marque « Illustration ».

## 3. `subjects` : les sujets exacts, du plus au moins central

```json
"subjects": ["Ousmane Dembélé", "Paris Saint-Germain Football Club"]
```

Donne des **noms complets** tels qu'ils apparaissent en titre de page Wikipédia : personne, équipe,
entreprise, produit, jeu, lieu. Exemples : « Ousmane Dembélé » (pas « Dembélé »), « AMD Ryzen »
(produit) plutôt que « AMD » si l'article parle des processeurs, « Grand Theft Auto VI », « Unreal
Engine ». Les `tags` servent aussi, mais `subjects` est prioritaire et plus précis.

## 4. `gallery` : plusieurs images sur la page de l'article

```json
"gallery": [ { "url": "https://…", "alt": "…", "credit": "…", "license": "CC BY 4.0", "source": "https://…", "kind": "photo" } ]
```

Même exigence que `cover` pour chaque image (24 au plus). La page de l'article affiche alors une galerie
avec visionneuse plein écran.

## Ce que tu ne dois JAMAIS fournir

- une image **sans licence de réutilisation** connue (photo d'agence, de presse, de Getty, AFP, Reuters…) ;
- l'image **Open Graph** / d'aperçu d'un article de presse (`og:image`) : elle n'est pas réutilisable ;
- une image générée présentée comme une photo réelle ;
- une photo d'une autre personne que celle citée (homonymes : vérifie le prénom) ;
- une URL non `https://` ou une image hébergée sur un service qui interdit les liens directs (Pixabay).

En cas de doute : n'envoie pas de `cover`, donne `subjects` ou `illustration`, et le site s'en charge.
