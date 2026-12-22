// Télécharge la voix de DAILY Vocal (62 Mo) avant la construction. Version et empreintes figées dans src/lib/voice/files.json.
// Un échec n'arrête pas la construction : l'app annonce alors que la voix est indisponible.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

const { source, files } = JSON.parse(readFileSync(new URL("../src/lib/voice/files.json", import.meta.url), "utf8"));
const dir = path.resolve(process.cwd(), "voice-model");
const sha = (b) => createHash("sha256").update(b).digest("hex");

async function get(name, expected) {
  const target = path.join(dir, name);
  if (existsSync(target) && sha(readFileSync(target)) === expected) return false;
  const res = await fetch(`${source}/${name}`, { signal: AbortSignal.timeout(90_000) });
  if (!res.ok) throw new Error(`${name} : réponse ${res.status}`);
  const body = Buffer.from(await res.arrayBuffer());
  if (sha(body) !== expected) throw new Error(`${name} : empreinte inattendue, fichier refusé`);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(`${target}.tmp`, body);
  renameSync(`${target}.tmp`, target);
  return true;
}

try {
  const done = await Promise.all(Object.entries(files).map(([name, hash]) => get(name, hash)));
  console.log(`Voix : ${done.filter(Boolean).length} fichier(s) téléchargé(s), ${done.length} vérifié(s).`);
} catch (error) {
  console.warn(`Voix indisponible, construction poursuivie sans elle : ${error.message}`);
}
