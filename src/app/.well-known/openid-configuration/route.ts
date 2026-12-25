import { loadConfig } from "@/server/config";
import { metadata } from "@/server/oidc";

export const dynamic = "force-dynamic";

export function GET(): Response {
  return Response.json(metadata(loadConfig().origin), {
    headers: { "access-control-allow-origin": "*", "cache-control": "public, max-age=300" },
  });
}
