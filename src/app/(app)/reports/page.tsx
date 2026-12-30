import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Reports } from "./view";

export const metadata: Metadata = { title: "Reports" };
export default function Page() { return <Serve name="reports" show={Reports} />; }
