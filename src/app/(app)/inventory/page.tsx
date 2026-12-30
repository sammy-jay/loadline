import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Inventory } from "./view";

export const metadata: Metadata = { title: "Inventory" };
type P = { searchParams: Promise<Record<string, string | string[] | undefined>> };
export default function Page(p: P) { return <Serve name="inventory" from={p} show={Inventory} />; }
