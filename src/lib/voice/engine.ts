import "server-only";
import { existsSync } from "node:fs";
import path from "node:path";
import { Mp3Encoder } from "@breezystack/lamejs";
import { layout, type Mark } from "./layout";

/**
 * Voix française Siwis (Piper, CC BY 4.0) calculée sur le serveur de DAILY : aucun texte n'est envoyé à un service vocal.
 * Le module natif n'est chargé qu'à la première phrase demandée.
 */
export type Spoken = { mp3: Buffer; marks: Mark[] };
type Audio = { samples: Float32Array; sampleRate: number };
type Tts = { generateAsync(o: { text: string; sid: number; speed: number; enableExternalBuffer: boolean }): Promise<Audio> };

const MODEL = "fr_FR-siwis-medium.onnx";
// Dossier embarqué dans la seule route audio (next.config.ts) : il ne doit pas alourdir les autres pages.
const dir = () => path.join(/* turbopackIgnore: true */ process.cwd(), ["voice", "model"].join("-"));
const KBPS = 48;

export const voiceInstalled = () => existsSync(path.join(dir(), MODEL));

let engine: Promise<Tts> | null = null;
function load(): Promise<Tts> {
  engine ??= (async () => {
    const mod = (await import("sherpa-onnx-node")) as unknown as { OfflineTts?: { createAsync(c: unknown): Promise<Tts> }; default?: { OfflineTts: { createAsync(c: unknown): Promise<Tts> } } };
    const OfflineTts = mod.OfflineTts ?? mod.default!.OfflineTts;
    const d = dir();
    return OfflineTts.createAsync({ model: { vits: { model: path.join(d, MODEL), tokens: path.join(d, "tokens.txt"), dataDir: path.join(d, "espeak-ng-data") }, numThreads: 2, debug: false, provider: "cpu" }, maxNumSentences: 1 });
  })().catch((e) => {
    engine = null;
    throw e;
  });
  return engine;
}

export async function speak(sentences: string[]): Promise<Spoken> {
  const tts = await load();
  const parts: Audio[] = [];
  for (const text of sentences) parts.push(await tts.generateAsync({ text, sid: 0, speed: 1, enableExternalBuffer: false }));
  const rate = parts[0]?.sampleRate ?? 22050;
  const { marks, total } = layout(parts.map((p) => p.samples.length), rate);
  const pcm = new Int16Array(total);
  parts.forEach((p, i) => {
    const offset = Math.round(marks[i].start * rate);
    for (let k = 0; k < p.samples.length; k++) pcm[offset + k] = Math.max(-1, Math.min(1, p.samples[k])) * 32767;
  });
  const encoder = new Mp3Encoder(1, rate, KBPS);
  const chunks: Buffer[] = [];
  for (let i = 0; i < pcm.length; i += 1152) chunks.push(Buffer.from(encoder.encodeBuffer(pcm.subarray(i, i + 1152))));
  chunks.push(Buffer.from(encoder.flush()));
  return { mp3: Buffer.concat(chunks), marks };
}
