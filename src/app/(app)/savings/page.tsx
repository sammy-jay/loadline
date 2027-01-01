import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Savings } from "./view";

export const metadata: Metadata = { title: "Savings" };
export default function Page() { return <Serve name="savings" show={Savings} />; }
