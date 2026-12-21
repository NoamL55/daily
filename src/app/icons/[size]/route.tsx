import { renderIcon } from "@/lib/icon";

const SIZES: Record<string, [number, boolean]> = { "192": [192, false], "512": [512, false], "maskable-512": [512, true] };

export async function GET(_: Request, { params }: { params: Promise<{ size: string }> }) {
  const spec = SIZES[(await params).size.replace(/\.png$/, "")];
  if (!spec) return new Response("Not found", { status: 404 });
  return renderIcon(spec[0], spec[1]);
}
