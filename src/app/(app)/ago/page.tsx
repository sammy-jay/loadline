import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Ago } from "./view";

export const metadata: Metadata = { title: "AGO tracker" };
export default function Page() { return <Serve name="ago" show={Ago} />; }
