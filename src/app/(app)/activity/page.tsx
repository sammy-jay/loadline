import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Activity } from "./view";

export const metadata: Metadata = { title: "Activity log" };
type P = { searchParams: Promise<Record<string, string | string[] | undefined>> };
export default function Page(p: P) { return <Serve name="activity" from={p} show={Activity} />; }
