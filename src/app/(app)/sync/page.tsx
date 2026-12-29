import type { Metadata } from "next";
import { Sync } from "./view";

export const metadata: Metadata = { title: "Offline changes" };
export default function Page() { return <Sync />; }
