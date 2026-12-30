import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { TestProject } from "vitest/node";
import { startLocal } from "../src/db/local";

declare module "vitest" { export interface ProvidedContext { mongo: string } }
/** One database server for all test files, in a folder that is thrown away afterwards. */
export default async function setup(project: TestProject) {
  const dir = await mkdtemp(path.join(tmpdir(), "loadline-test-")), local = await startLocal(dir);
  project.provide("mongo", local.uri);
  return async () => { await local.stop(); await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); };
}
