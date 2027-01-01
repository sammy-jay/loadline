import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Tickets } from "./view";

export const metadata: Metadata = { title: "Job tickets" };
export default function Page() { return <Serve name="tickets" show={Tickets} />; }
