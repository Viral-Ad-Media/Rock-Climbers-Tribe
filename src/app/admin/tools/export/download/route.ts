import { getSession, roleOf } from "@/lib/session";
import { site } from "@/lib/site";
import { toWxr } from "@/lib/transfer";
import { buildExport, type ExportWhat } from "@/lib/transfer-server";

export async function GET(request: Request) {
  const session = await getSession();
  if (!session || roleOf(session.user) !== "admin") return new Response("Forbidden", { status: 403 });
  const params = new URL(request.url).searchParams;
  const what = (["all", "post", "page"].includes(params.get("content") ?? "") ? params.get("content") : "all") as ExportWhat;
  const format = params.get("format") === "wxr" ? "wxr" : "json";
  const data = await buildExport(what);
  const stamp = new Date().toISOString().slice(0, 10);
  const name = `rockclimberstribe-${what === "all" ? "everything" : `${what}s`}-${stamp}`;
  if (format === "wxr") {
    return new Response(toWxr(data, site), {
      headers: { "Content-Type": "application/xml; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.xml"`, "Cache-Control": "no-store" },
    });
  }
  return new Response(JSON.stringify(data, null, 1), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.json"`, "Cache-Control": "no-store" },
  });
}
