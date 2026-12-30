import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { requireSession } from "@/lib/auth";
import { findContractor } from "@/data/views";
import { Contractor } from "./view";

type P = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { return { title: (await findContractor(await requireSession(), (await params).id))?.name ?? "Contractor" }; }
export default function Page(p: P) { return <Serve name="contractor" from={p} show={Contractor} />; }
