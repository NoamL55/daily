import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { expect, test } from "@playwright/test";
import { login } from "../e2e/helpers";

/**
 * Vraie application de bureau, dans un profil jetable et sans compte : son propre moteur se connecte et publie.
 * Facultatif : CODEX_EXE=<chemin de codex.exe> npx playwright test -c playwright.assistant.config.ts application
 */
const EXE = process.env.CODEX_EXE;
test.skip(!EXE, "CODEX_EXE non défini");

type Message = { id?: number; method?: string; params?: Record<string, unknown>; result?: Record<string, never>; error?: { message: string } };

test("l'application de bureau se connecte, liste les outils et publie", async ({ page, baseURL }) => {
  const home = mkdtempSync(path.join(os.tmpdir(), "daily-appli-"));
  writeFileSync(path.join(home, "config.toml"), `mcp_oauth_credentials_store = "file"\napproval_policy = "never"\n\n[mcp_servers.DAILY]\nurl = "${baseURL}/mcp"\n`);
  const app = spawn(EXE!, ["app-server"], { env: { ...process.env, CODEX_HOME: home }, stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
  const seen: Message[] = [];
  createInterface({ input: app.stdout }).on("line", (l) => { try { seen.push(JSON.parse(l) as Message); } catch { /* ligne de journal */ } });
  let id = 0;
  const send = (m: object) => app.stdin.write(`${JSON.stringify(m)}\n`);
  const waitFor = async (find: (m: Message) => boolean) => { await expect.poll(() => seen.some(find), { timeout: 30_000 }).toBe(true); return seen.find(find)!; };
  const call = async (method: string, params: object = {}) => {
    const n = ++id;
    send({ id: n, method, params });
    const m = await waitFor((x) => x.id === n && !x.method);
    if (m.error) throw new Error(`${method} : ${m.error.message}`);
    return m.result!;
  };
  try {
    await call("initialize", { clientInfo: { name: "daily_essai", title: "Essai", version: "1" }, capabilities: { experimentalApi: true } });
    send({ method: "initialized" });
    const { authorizationUrl } = await call("mcpServer/oauth/login", { name: "DAILY" });
    await login(page);
    await page.goto(authorizationUrl);
    await expect(page.getByText("cet ordinateur")).toBeVisible();
    await page.getByRole("button", { name: "Autoriser" }).click();
    const done = await waitFor((m) => m.method === "mcpServer/oauthLogin/completed");
    expect(done.params).toMatchObject({ name: "DAILY", success: true });
    const status = JSON.stringify(await call("mcpServerStatus/list", {}));
    for (const tool of ["etat_daily", "publier_edition", "completer_edition", "verifier_visibilite"]) expect(status).toContain(tool);
    const { thread } = (await call("thread/start", { cwd: home })) as unknown as { thread: { id: string } };
    const runTool = async (tool: string, args: object = {}) => JSON.stringify(await call("mcpServer/tool/call", { threadId: thread.id, server: "DAILY", tool, arguments: args }));
    const published = await runTool("completer_edition", { note: "essai", rubriques: { news: { world: [{ id: "essai-application", title: "Pont fictif rouvert", summary: "Résumé fictif.", sources: [{ name: "Source fictive", url: "https://example.org/pont" }] }] } } });
    expect(published).toMatch(/visible\\*":\s*true/);
  } finally {
    app.kill();
  }
});
