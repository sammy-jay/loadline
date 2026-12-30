import { local } from "./dates";

/** The tests stop the clock, so their dates never go out of date. */
const stopped = () => (process.env.NODE_ENV === "test" ? process.env.TEST_NOW : undefined);
export const now = () => (stopped() ? new Date(stopped()!) : new Date());
export const today = () => local(now()).date;
