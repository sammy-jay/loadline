import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Billing } from "./view";

export const metadata: Metadata = { title: "Billing" };
export default function Page() { return <Serve name="billing" show={Billing} />; }
