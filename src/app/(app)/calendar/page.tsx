import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { Calendar } from "./view";

export const metadata: Metadata = { title: "Calendar" };
export default function Page() { return <Serve name="calendar" show={Calendar} />; }
