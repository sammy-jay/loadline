import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Team } from "./view";

export const metadata: Metadata = { title: "Team" };
export default function Page() { return <Serve name="team" show={Team} />; }
