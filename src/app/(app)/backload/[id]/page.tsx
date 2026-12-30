import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { requireSession } from "@/lib/auth";
import { findBackload } from "@/data/views";
import { Manifest } from "./view";

type P = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { return { title: (await findBackload(await requireSession("Backload"), (await params).id))?.number ?? "Backload" }; }
export default function Page(p: P) { return <Serve name="backload" from={p} show={Manifest} />; }
