import { APP_NAME } from "@/lib/app";
import { NextResponse } from "next/server";
import { withSession } from "@/lib/http";
import type { ImportKind } from "@/db/schema";
import { FIELDS, KINDS } from "@/lib/import";
import { plainXlsx } from "@/lib/read-sheet";
import { fileHeaders, XLSX } from "@/lib/download";

const SAY = { text: "Any text", number: "A number, such as 420", date: "Day, month, year, such as 27/12/2026", site: "The name of one of your sites", contractor: `The contractor's name, as it is in ${APP_NAME}`, currency: "USD or NGN" };
export const GET = (req: Request, { params }: { params: Promise<{ kind: string }> }) => withSession(req, async () => {
  const { kind } = await params;
  if (!Object.hasOwn(KINDS, kind)) return NextResponse.json({ error: "There is no such template" }, { status: 404 });
  const k = kind as ImportKind;
  return new Response((await plainXlsx(KINDS[k].title, FIELDS[k].map((f) => f.label), [], FIELDS[k].map((f) => [f.label, `${SAY[f.kind]}${f.required ? "" : ". You can leave it blank."}`]))) as unknown as BodyInit, { headers: fileHeaders(`${APP_NAME} ${KINDS[k].title.toLowerCase()} template.xlsx`, XLSX) });
});
