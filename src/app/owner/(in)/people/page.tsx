import type { Metadata } from "next";
import { OwnerServe } from "@/owner/ui/serve";
import { People } from "./view";

export const metadata: Metadata = { title: "People" };
export default function Page() { return <OwnerServe name="people" show={People} />; }
