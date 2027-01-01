"use client";
import { SecondStep } from "@/components/second";
export const Must = () => <SecondStep on={false} onChange={(on) => on && window.location.assign("/overview")} />;
