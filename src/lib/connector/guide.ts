import actualites from "../../../docs/modele/actualites.json";
import edition from "../../../docs/modele/edition.json";
import fin from "../../../docs/modele/fin.json";
import innovations from "../../../docs/modele/innovations.json";
import jeux from "../../../docs/modele/jeux.json";
import psg from "../../../docs/modele/psg.json";
import tech from "../../../docs/modele/tech.json";

/** Rappel envoyé à ChatGPT dès la connexion. Court : il est relu à chaque conversation. */
export const INSTRUCTIONS = `DAILY est le journal privé du propriétaire. Chaque matin :
1. etat_daily : ce qui est déjà en ligne aujourd'hui et les sujets à ne pas reprendre.
2. publier_edition tout de suite, même avec une simple salutation : l'édition du jour existe.
3. completer_edition, une rubrique à la fois, dès qu'elle est prête. modele_edition donne le format exact.
4. verifier_visibilite à la fin.
Ne dis « publiée » que si la réponse contient visible: true. En cas d'erreur, corrige ce qui est listé et renvoie.
N'invente aucune information, source, image ni score. Une rubrique sans nouveauté reste vide. Aucun mot de passe, code ni jeton dans une édition.`;

const patchOf = (m: { patch: object }) => m.patch;

/** Formats exacts, tirés des modèles du guide de publication (docs/modele). */
export const MODELS = {
  edition: { outil: "publier_edition", champ: "edition", exemple: { ...edition, note: undefined } },
  actualites: { outil: "completer_edition", champ: "rubriques", exemple: patchOf(actualites) },
  psg: { outil: "completer_edition", champ: "rubriques", exemple: patchOf(psg) },
  tech: { outil: "completer_edition", champ: "rubriques", exemple: patchOf(tech) },
  jeux: { outil: "completer_edition", champ: "rubriques", exemple: patchOf(jeux) },
  innovations: { outil: "completer_edition", champ: "rubriques", exemple: patchOf(innovations) },
  fin: { outil: "completer_edition", champ: "rubriques", exemple: patchOf(fin) },
} as const;
export type ModelName = keyof typeof MODELS;
export const MODEL_NAMES = Object.keys(MODELS) as [ModelName, ...ModelName[]];

export const RULES = [
  "Un article demande id, title, summary et au moins une source avec son adresse. Le reste est facultatif.",
  "Même id : l'article est mis à jour. Nouvel id : il est ajouté. Pour en retirer un : { \"id\": \"…\", \"_delete\": true }.",
  "Un sujet déjà présenté est masqué, sauf évolution réelle décrite dans followUp.change.",
  "Les textes [DÉMO] des modèles sont fictifs : ne les publie jamais.",
  "schemaVersion, generatedAt et updatedAt sont remplis par DAILY avec l'heure réelle : inutile de les calculer.",
];
