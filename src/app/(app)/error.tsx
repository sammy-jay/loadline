"use client";
import { Icon } from "@/components/icons";
import { useEffect } from "react";

export default function Failed({ error, retry }: { error: Error; retry(): void }) {
  useEffect(() => {
    console.error(error);
    // A connection that drops halfway can leave a page unfinished. Loading it once more nearly always helps.
    const at = Number(sessionStorage.getItem("reloaded")) || 0;
    if (Date.now() - at > 30000) { sessionStorage.setItem("reloaded", String(Date.now())); window.location.reload(); }
  }, [error]);
  return <><header className="top"><h1>Something went wrong</h1></header><div className="empty" role="alert"><span className="empty-mark"><Icon name="alert" size={20} /></span><b>This page could not be shown</b>Nothing was changed. Try again, or open another page from the menu.<div><button className="btn primary" onClick={() => retry()}>Try again</button></div></div></>;
}
