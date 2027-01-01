import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Rentals } from "./view";

export const metadata: Metadata = { title: "Hires" };
export default function Page() { return <Serve name="rentals" show={Rentals} />; }
