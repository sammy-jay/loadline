import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Rentals } from "./view";

export const metadata: Metadata = { title: "Rentals" };
export default function Page() { return <Serve name="rentals" show={Rentals} />; }
