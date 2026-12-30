import type { Metadata } from "next";
import { OwnerServe } from "@/owner/ui/serve";
import { Settings } from "./view";

export const metadata: Metadata = { title: "Settings" };
export default function Page() { return <OwnerServe name="settings" show={Settings} />; }
