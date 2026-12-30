import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Contractors } from "./view";

export const metadata: Metadata = { title: "Contractors" };
export default function Page() { return <Serve name="contractors" show={Contractors} />; }
