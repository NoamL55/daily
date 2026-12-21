import { expect, it } from "vitest";
import { wikipediaIllustration } from "@/lib/services/wikimedia";
it.skipIf(process.env.DAILY_DISABLE_LIVE === "1" || !process.env.DAILY_LIVE_TESTS)("résout une illustration réelle avec licence libre (réseau)", async () => {
  for (const ref of ["fr:Eurostar", "fr:Parc des Princes"]) {
    const r = await wikipediaIllustration(ref, "test");
    console.log(ref, JSON.stringify(r));
    expect(r?.url).toMatch(/^https:\/\/(upload|thumb)\.wikimedia\.org\//);
    expect(r?.license).toBeTruthy();
    expect(r?.kind).toBe("illustration");
  }
}, 30000);
