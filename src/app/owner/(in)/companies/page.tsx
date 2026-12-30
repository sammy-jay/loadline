import type { Metadata } from "next";
import { OwnerServe } from "@/owner/ui/serve";
import { Companies } from "./view";

export const metadata: Metadata = { title: "Companies" };
export default function Page() { return <OwnerServe name="companies" show={Companies} />; }
