import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Counts } from "./view";

export const metadata: Metadata = { title: "Stock counts" };
export default function Page() { return <Serve name="counts" show={Counts} />; }
