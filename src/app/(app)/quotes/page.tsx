import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Quotes } from "./view";

export const metadata: Metadata = { title: "Quotes" };
export default function Page() { return <Serve name="quotes" show={Quotes} />; }
