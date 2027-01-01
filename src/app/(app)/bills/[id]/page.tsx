import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Bill } from "./view";

type P = { params: Promise<{ id: string }> };
export const metadata: Metadata = { title: "Bill" };
export default function Page(p: P) { return <Serve name="bill" from={p} show={Bill} />; }
