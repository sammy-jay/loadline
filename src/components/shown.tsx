"use client";
import { useEffect, type ComponentType } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Ask, Seen, ViewData, ViewName } from "@/data/views";
import { useLive, useView } from "./live";
import { Empty, LinkBtn } from "./ui";
import { Top } from "./top";

/** A page that keeps itself up to date: it starts with what the server sent and follows every change after that. */
export function Shown<K extends ViewName>({ name, q, first, show: Show }: { name: K; q: Ask; first: Seen<K>; show: ComponentType<ViewData<K>> }) {
  const { seen, error, key } = useView(name, q, first), { rev } = useLive(), client = useQueryClient();
  // A page brought back by the browser's back button can be older than what this tab already knows.
  useEffect(() => { if (first.rev < rev()) void client.invalidateQueries({ queryKey: key }); }, [first]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error?.status === 404) return <><Top title="Not here any more" /><Empty icon="history" title="Someone removed this">The activity log says who did it, and when. Files can be put back from there.<div><LinkBtn href="/activity" className="primary">Open the activity log</LinkBtn></div></Empty></>;
  const Page = Show as ComponentType<object>;
  return <Page {...(seen.data as object)} />;
}
