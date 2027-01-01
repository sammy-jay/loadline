import type { Metadata } from "next";
import { Serve } from "@/components/serve";
import { EquipmentPage } from "./view";

export const metadata: Metadata = { title: "Equipment" };
export default function Page() { return <Serve name="equipment" show={EquipmentPage} />; }
