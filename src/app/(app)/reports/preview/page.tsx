import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Preview } from "./view";

export const metadata: Metadata = { title: "Report" };
type P = { searchParams: Promise<Record<string, string | string[] | undefined>> };
export default function Page(p: P) { return <Serve name="preview" from={p} show={Preview} />; }
