import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Backload } from "./view";

export const metadata: Metadata = { title: "Backload" };
export default function Page() { return <Serve name="backloads" show={Backload} />; }
