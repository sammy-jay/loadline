import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Overview } from "./view";

export const metadata: Metadata = { title: "Overview" };
export default function Page() { return <Serve name="overview" show={Overview} />; }
