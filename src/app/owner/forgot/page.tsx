import type { Metadata } from "next";
import { Door, OwnerForgot } from "@/owner/ui/doors";

export const metadata: Metadata = { title: "Choose a new password" };
export default function Page() { return <Door><OwnerForgot /></Door>; }
