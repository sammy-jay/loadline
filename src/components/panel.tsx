"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "./icons";

/** Details beside a list. It is only there while something is picked, and closes with the cross, Escape or a second click on the row. */
export function Panel({ name, onClose, className = "", children }: { name: string; onClose(): void; className?: string; children: ReactNode }) {
  const box = useRef<HTMLElement>(null), close = useRef(() => {});
  useEffect(() => {
    close.current = () => {
      // Someone using the keyboard goes back to the row they came from.
      const row = box.current?.contains(document.activeElement) ? document.querySelector<HTMLElement>("tr.on .row-btn") : null;
      onClose();
      row?.focus();
    };
  });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("dialog[open]")) return;
      const at = e.target as HTMLElement;
      if (at.matches?.("input, select, textarea") && !box.current?.contains(at)) return;
      close.current();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  return <>
    <div className={`aside-veil ${className}`} onClick={() => close.current()} />
    <aside ref={box} className={`aside closable ${className}`} aria-label={name}><div className="stick">
      <button className="close" aria-label="Close details" title="Close (Esc)" onClick={() => close.current()}><Icon name="close" size={16} /></button>
      {children}
    </div></aside>
  </>;
}
