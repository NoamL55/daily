/**
 * Calcule l'empreinte du mot de passe du propriétaire.
 * Le mot de passe est saisi au clavier sans être affiché, jamais passé en argument
 * (il resterait dans l'historique du terminal) et jamais écrit sur le disque.
 * Usage : npm run auth:hash
 */
import { hashPassword } from "../src/lib/auth/password";

const MIN_LENGTH = 12;

function promptHidden(label: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    process.stderr.write(label);
    let value = "";
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const finish = (error?: Error) => {
      stdin.removeListener("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      process.stderr.write("\n");
      if (error) reject(error);
      else resolve(value);
    };
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n" || ch === "\u0004") return finish();
        if (ch === "\u0003") return finish(new Error("Saisie annulée"));
        if (ch === "\u007f" || ch === "\b") {
          if (value.length > 0) {
            value = Array.from(value).slice(0, -1).join("");
            process.stderr.write("\b \b");
          }
        } else if (ch >= " ") {
          value += ch;
          process.stderr.write("*");
        }
      }
    };
    stdin.on("data", onData);
  });
}

/** Entrée redirigée (tube) : deux lignes attendues, mot de passe puis confirmation. */
async function readPiped(): Promise<[string, string]> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  const [first = "", second = ""] = Buffer.concat(chunks).toString("utf8").split(/\r?\n/);
  return [first, second];
}

async function main() {
  const [password, confirmation] = process.stdin.isTTY
    ? [await promptHidden(`Mot de passe (${MIN_LENGTH} caractères minimum, saisie masquée) : `), await promptHidden("Confirmation : ")]
    : await readPiped();

  if (Array.from(password).length < MIN_LENGTH) throw new Error(`Mot de passe trop court : ${MIN_LENGTH} caractères minimum.`);
  if (password !== confirmation) throw new Error("Les deux saisies ne correspondent pas.");

  const hash = await hashPassword(password);
  console.error("\nLigne à enregistrer dans les variables d'environnement du serveur (ce n'est pas le mot de passe, mais gardez-la privée) :");
  console.log(`DAILY_PASSWORD_HASH=${hash}`);
}

main().catch((error: Error) => {
  console.error(`\nErreur : ${error.message}`);
  process.exit(1);
});
