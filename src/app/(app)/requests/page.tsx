import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Requests } from "./view";

export const metadata: Metadata = { title: "Requests" };
export default function Page() { return <Serve name="requests" show={Requests} />; }
