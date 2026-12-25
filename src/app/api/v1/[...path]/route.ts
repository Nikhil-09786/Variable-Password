import { handle } from "@/server/router";
import { runtime as startRuntime } from "@/server/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function route(request: Request, { params }: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const { path } = await params;
  return handle(request, path.join("/"), await startRuntime());
}

export { route as GET, route as POST, route as OPTIONS };
