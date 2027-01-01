import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { AskPage } from "./view";

export const metadata: Metadata = { title: "Ask" };
type P = { searchParams: Promise<Record<string, string | string[] | undefined>> };
export default function Page(p: P) { return <Serve name="ask" from={p} show={AskPage} />; }
