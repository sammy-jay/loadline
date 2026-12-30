import type { ComponentType } from "react";
import { notFound } from "next/navigation";
import { requireOwner } from "../auth";
import { readOwnerView, type ViewName, type ViewOf } from "../views";
import { OwnerShown } from "./shown";

/** Draws a page with its figures already in it. */
export async function OwnerServe<K extends ViewName>({ name, q = {}, show }: { name: K; q?: Record<string, string>; show: ComponentType<ViewOf<K>> }) {
  const first = await readOwnerView(await requireOwner(), name, q);
  if (!first) notFound();
  return <OwnerShown key={q.id ?? ""} name={name} q={q} first={first} show={show} />;
}
