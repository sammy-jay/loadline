import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getOwner } from "@/owner/auth";
import { Door, OwnerSignIn } from "@/owner/ui/doors";

export const metadata: Metadata = { title: "Sign in" };
export default async function Page() { if (await getOwner()) redirect("/owner"); return <Door><OwnerSignIn /></Door>; }
