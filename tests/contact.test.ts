import { beforeAll, describe, expect, it } from "vitest";
import { sample } from "./setup";
import { takeLetter } from "@/lib/contact";

let x: Awaited<ReturnType<typeof sample>>;
beforeAll(async () => { x = await sample(); });
const letter = { name: "Sam Reed", email: "Sam@Test.example", company: "", message: "How do we start?" };
const kept = async () => (await x.db.messages.find({})).filter((m) => m.subject.startsWith("Question from"));

describe("the contact page", () => {
  it("says what is missing and keeps nothing", async () => {
    expect(await takeLetter(x.db, { ...letter, name: " " })).toEqual({ error: "Fill in your name" });
    expect(await takeLetter(x.db, { ...letter, email: "nope" })).toEqual({ error: "That email address does not look right" });
    expect(await takeLetter(x.db, { ...letter, message: "" })).toEqual({ error: "Write your question first" });
    expect(await kept()).toHaveLength(0);
  });
  it("keeps the message, on one subject line and outside every company", async () => {
    expect(await takeLetter(x.db, { ...letter, name: "Sam\r\nBcc: all@test.example" })).toEqual({ from: "sam@test.example" });
    const [m] = await kept();
    expect(m.subject).toBe("Question from Sam Bcc: all@test.example");
    expect(m.companyId).toBeNull();
    expect(m.body).toContain("How do we start?");
  });
  it("stops after three from one address in an hour", async () => {
    await takeLetter(x.db, letter); await takeLetter(x.db, letter);
    expect(await takeLetter(x.db, letter)).toHaveProperty("error");
    expect(await kept()).toHaveLength(3);
    expect(await takeLetter(x.db, { ...letter, email: "other@test.example" })).toEqual({ from: "other@test.example" });
  });
});
