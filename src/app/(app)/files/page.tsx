import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Files } from "./view";

export const metadata: Metadata = { title: "Files" };
export default function Page() { return <Serve name="files" show={Files} />; }
