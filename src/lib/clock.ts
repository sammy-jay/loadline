import { local } from "./dates";

/** DEMO_NOW stops the clock so the sample company always shows the day in the design. */
export function now(): Date {
  const demo = process.env.DEMO_NOW;
  return demo ? new Date(demo) : new Date();
}
export const today = () => local(now()).date;
