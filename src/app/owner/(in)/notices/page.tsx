import type { Metadata } from "next";
import { OwnerServe } from "@/owner/ui/serve";
import { Notices } from "./view";

export const metadata: Metadata = { title: "Notices" };
export default function Page() { return <OwnerServe name="notices" show={Notices} />; }
