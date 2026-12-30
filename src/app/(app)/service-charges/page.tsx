import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { ServiceCharges } from "./view";

export const metadata: Metadata = { title: "Service charges" };
export default function Page() { return <Serve name="charges" show={ServiceCharges} />; }
