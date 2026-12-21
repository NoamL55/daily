/**
 * Configuration du projet Vercel de DAILY, à lancer une fois par le propriétaire :
 *   npm run setup:vercel
 *
 * - Les secrets sont saisis de façon masquée ou générés ici, puis envoyés
 *   directement à Vercel par l'entrée standard : ils ne sont jamais affichés,
 *   jamais écrits sur le disque, jamais placés dans une ligne de commande.
 * - Prérequis : `npx vercel login` déjà fait, et un jeton GitHub à granularité
 *   fine sur le seul dépôt de données NoamL55/daily-data (Contents : Read and write).
 */
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { hashPassword } from "../src/lib/auth/password";

const REPO = process.env.DAILY_GITHUB_REPO || "NoamL55/daily-data";
const ENVIRONMENTS = ["production"] as const;
const isWindows = process.platform === "win32";

function run(args: string[], input?: string): Promise<{ code: number; out: string }> {
  return new Promise((resolve) => {
    const child = spawn(isWindows ? "npx.cmd" : "npx", ["--yes", "vercel@latest", ...args], { stdio: [input === undefined ? "inherit" : "pipe", "pipe", "pipe"], shell: isWindows });
    let out = "";
    child.stdout?.on("data", (d) => (out += d));
    child.stderr?.on("data", (d) => (out += d));
    if (input !== undefined) {
      child.stdin?.write(input);
      child.stdin?.end();
    }
    child.on("close", (code) => resolve({ code: code ?? 1, out }));
  });
}

/** Saisie masquée : rien n'est affiché à l'écran. */
function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    stdin.setRawMode?.(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n") {
          stdin.setRawMode?.(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          resolve(value);
          return;
        }
        if (ch === "\u0003") process.exit(130);
        if (ch === "\u007f" || ch === "\b") value = value.slice(0, -1);
        else value += ch;
      }
    };
    stdin.on("data", onData);
  });
}

async function setEnv(name: string, value: string, sensitive: boolean) {
  for (const env of ENVIRONMENTS) {
    await run(["env", "rm", name, env, "--yes"]);
    const res = await run(["env", "add", name, env, ...(sensitive ? ["--sensitive"] : [])], value);
    if (res.code !== 0) {
      console.error(`Échec pour ${name} (${env}) :\n${res.out.replace(value, "•••")}`);
      process.exit(1);
    }
  }
  console.log(`  ✓ ${name}`);
}

async function main() {
  console.log("\nDAILY — configuration de Vercel\n");
  const who = await run(["whoami"]);
  if (who.code !== 0 || /Logged out|not logged/i.test(who.out)) {
    console.error("Tu n'es pas connecté à Vercel. Lance d'abord : npx vercel login");
    process.exit(1);
  }

  console.log("1/4 Liaison du dossier au projet Vercel « daily »…");
  const link = await run(["link", "--yes", "--project", "daily"]);
  if (link.code !== 0) {
    console.error(link.out);
    process.exit(1);
  }
  console.log("  ✓ projet lié");

  console.log("\n2/4 Secrets");
  let password = "";
  for (;;) {
    password = await askHidden("  Choisis le mot de passe de DAILY (12 caractères minimum) : ");
    if (password.length < 12) {
      console.log("  Trop court, recommence.");
      continue;
    }
    const confirm = await askHidden("  Confirme le mot de passe : ");
    if (confirm === password) break;
    console.log("  Les deux saisies diffèrent, recommence.");
  }
  const githubToken = await askHidden("  Colle le jeton GitHub (granularité fine, dépôt daily seulement) : ");
  if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(githubToken.trim())) {
    console.error("  Ce jeton ne ressemble pas à un jeton GitHub. Rien n'a été envoyé.");
    process.exit(1);
  }
  const publishToken = randomBytes(32).toString("base64url");

  console.log("\n3/4 Envoi des variables à Vercel (production)");
  await setEnv("DAILY_PASSWORD_HASH", await hashPassword(password), true);
  await setEnv("DAILY_SESSION_SECRET", randomBytes(48).toString("base64url"), true);
  await setEnv("DAILY_PUBLISH_TOKEN_SHA256", createHash("sha256").update(publishToken).digest("hex"), true);
  await setEnv("DAILY_GITHUB_TOKEN", githubToken.trim(), true);
  await setEnv("DAILY_GITHUB_REPO", REPO, false);
  await setEnv("DAILY_GITHUB_BRANCH", "main", false);
  password = "";

  console.log("\n4/4 Connexion au dépôt GitHub (déploiement automatique à chaque modification du code)…");
  const git = await run(["git", "connect", `https://github.com/${REPO}`, "--yes"]);
  console.log(git.code === 0 ? "  ✓ dépôt connecté" : "  ⚠ Connexion automatique impossible ici : fais-la dans Vercel > Project > Settings > Git.");

  console.log("\nDéploiement en production…");
  const deploy = await run(["deploy", "--prod", "--yes"]);
  const url = /https:\/\/[^\s]+\.vercel\.app/.exec(deploy.out)?.[0];
  if (deploy.code !== 0) {
    console.error(deploy.out);
    process.exit(1);
  }
  console.log(`  ✓ déployé${url ? ` : ${url}` : ""}`);

  console.log(
    "\nJeton de publication pour l'API (facultatif : ChatGPT publie normalement via GitHub)." +
      "\nIl n'est affiché qu'une fois. Ne le colle jamais dans une conversation ; garde-le dans ton gestionnaire de mots de passe :\n\n  " +
      publishToken +
      "\n",
  );
  console.log("Terminé. Ouvre le site, connecte-toi avec ton mot de passe, puis ajoute-le à l'écran d'accueil de l'iPhone.\n");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
