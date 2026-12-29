import { NextResponse } from "next/server";
import { withSession } from "@/lib/http";
import { getFiles } from "@/data/tables";
import { canSeeFile } from "@/data/search";
import { paperOf } from "@/data/paper";
import { fetchKept } from "@/lib/storage";
import { paperPdf } from "@/lib/pdf";
import { fileHeaders, PDF } from "@/lib/download";

export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) => withSession(req, async (s) => {
  const { id } = await params;
  const f = (await getFiles(s.company.id)).find((x) => String(x.id) === id);
  if (!f || f.missing || !canSeeFile(s.user.role, f)) return NextResponse.json({ error: "This file was not found" }, { status: 404 });
  const save = new URL(req.url).searchParams.has("download");
  if (f.storageKey) return new Response(new Uint8Array(await fetchKept(f.storageKey)), { headers: { ...fileHeaders(f.name, f.mime ?? "application/octet-stream", !save && /^(image\/|application\/pdf)/.test(f.mime ?? "")), ...(f.mime === PDF ? {} : { "content-security-policy": "default-src 'none'; sandbox" }) } });
  const paper = await paperOf(s, f);
  if (!paper) return NextResponse.json({ error: "This sample photo has no file behind it" }, { status: 404 });
  return new Response((await paperPdf(paper, s.company.name)) as BodyInit, { headers: fileHeaders(f.name, PDF, !save) });
});
