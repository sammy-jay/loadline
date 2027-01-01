import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Budgets } from "./view";

export const metadata: Metadata = { title: "Budgets" };
export default function Page() { return <Serve name="budgets" show={Budgets} />; }
