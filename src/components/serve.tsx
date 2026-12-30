import type { ComponentType } from "react";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { only, readView, views, type ViewData, type ViewName } from "@/data/views";
import { Shown } from "./shown";

type Props = { params?: Promise<Record<string, string>>; searchParams?: Promise<Record<string, string | string[] | undefined>> };
/** Draws a page with its records already in it. From then on the page keeps itself up to date. */
export async function Serve<K extends ViewName>({ name, from, show }: { name: K; from?: Props; show: ComponentType<ViewData<K>> }) {
  const s = await requireSession(views[name].need);
  const q = only(name, { ...(await from?.searchParams), ...(await from?.params) }), first = await readView(s, name, q);
  if (!first) notFound();
  return <Shown key={q.id ?? ""} name={name} q={q} first={first} show={show} />;
}
