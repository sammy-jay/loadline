import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { requireSession } from "@/lib/auth";
import { findFile } from "@/data/views";
import { FileView } from "./view";

type P = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { return { title: (await findFile(await requireSession(), (await params).id))?.name ?? "File" }; }
export default function Page(p: P) { return <Serve name="file" from={p} show={FileView} />; }
