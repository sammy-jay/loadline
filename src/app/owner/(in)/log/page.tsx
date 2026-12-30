import type { Metadata } from "next";
import { OwnerServe } from "@/owner/ui/serve";
import { OwnerLog } from "./view";

export const metadata: Metadata = { title: "Owner log" };
export default function Page() { return <OwnerServe name="log" show={OwnerLog} />; }
