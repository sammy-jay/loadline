import type { Metadata } from "next";
import { OwnerServe } from "@/owner/ui/serve";
import { Billing } from "./view";

export const metadata: Metadata = { title: "Billing" };
export default function Page() { return <OwnerServe name="billing" show={Billing} />; }
