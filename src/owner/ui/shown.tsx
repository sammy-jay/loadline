"use client";
import type { ComponentType } from "react";
import { Empty, LinkBtn } from "@/components/ui";
import type { Seen, ViewName, ViewOf } from "../views";
import { useOwnerView } from "./live";
import { OwnerTop } from "./shell";

/** A page that keeps itself up to date: it starts with what the server sent and follows every change after that. */
export function OwnerShown<K extends ViewName>({ name, q, first, show }: { name: K; q: Record<string, string>; first: Seen<K>; show: ComponentType<ViewOf<K>> }) {
  const { data, gone } = useOwnerView(name, q, first), Page = show as ComponentType<object>;
  if (gone) return <><OwnerTop title="Not here any more" /><Empty icon="building" title="This was deleted">The owner log says who did it, and when.<div><LinkBtn href="/owner/log" className="primary">Open the owner log</LinkBtn></div></Empty></>;
  return <Page {...(data as object)} />;
}
