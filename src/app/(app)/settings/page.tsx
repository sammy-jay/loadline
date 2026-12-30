import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Settings } from "./view";

export const metadata: Metadata = { title: "Settings" };
export default function Page() { return <Serve name="settings" show={Settings} />; }
