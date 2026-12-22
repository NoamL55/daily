/**
 * Génère les secrets du déploiement. Rien n'est écrit sur le disque.
 * Usage : npm run secrets:new
 */
import { createHash, randomBytes } from "node:crypto";

const sessionSecret = randomBytes(48).toString("base64url");
const publishToken = `daily_${randomBytes(32).toString("base64url")}`;
const contextToken = `daily_ctx_${randomBytes(32).toString("base64url")}`;
const publishTokenHash = createHash("sha256").update(publishToken).digest("hex");

console.log("# Variables d'environnement à enregistrer côté serveur (Vercel, .env.local) :");
console.log(`DAILY_SESSION_SECRET=${sessionSecret}`);
console.log(`DAILY_ENCRYPTION_KEY=${randomBytes(32).toString("base64")}`);
console.log(`DAILY_PUBLISH_TOKEN_SHA256=${publishTokenHash}`);
console.log(`DAILY_CONTEXT_TOKEN_SHA256=${createHash("sha256").update(contextToken).digest("hex")}`);
console.log("");
console.log("# Jeton de publication EN CLAIR : il n'est affiché qu'une seule fois, ici.");
console.log("# Le site n'en conserve que l'empreinte SHA-256 ci-dessus : il est impossible de le retrouver ensuite.");
console.log("# À copier maintenant dans l'outil qui publie les briefings (en-tête « Authorization: Bearer <jeton> »),");
console.log("# puis à ne conserver nulle part ailleurs. En cas de perte ou de doute : relancer ce script et remplacer les deux valeurs.");
console.log(`Jeton de publication : ${publishToken}`);
console.log(`Jeton de lecture du contexte (facultatif, lecture seule) : ${contextToken}`);
console.log("");
console.log("# Changer DAILY_SESSION_SECRET déconnecte toutes les sessions ouvertes.");
