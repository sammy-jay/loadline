import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Labels } from "./view";

export const metadata: Metadata = { title: "QR labels" };
type P = { searchParams: Promise<Record<string, string | string[] | undefined>> };
export default function Page(p: P) { return <Serve name="labels" from={p} show={Labels} />; }
