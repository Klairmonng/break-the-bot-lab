import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

// The Node flags the "mock" script passes before server.js.
function mockNodeFlags() {
  const [command, ...args] = pkg.scripts.mock.split(/\s+/);
  assert.equal(command, "node");
  return args.slice(0, args.indexOf("server.js"));
}

// Runs Node with the mock script's flags in a folder holding `dotenv` as .env (none if undefined).
function workshopCodeSeenByMock(dotenv) {
  const scratch = join(root, ".tmp");
  mkdirSync(scratch, { recursive: true });
  const dir = mkdtempSync(join(scratch, "mock-env-"));
  try {
    if (dotenv !== undefined) writeFileSync(join(dir, ".env"), dotenv);
    const { WORKSHOP_CODE, ...env } = process.env;
    return execFileSync(process.execPath, [...mockNodeFlags(), "-p", "process.env.WORKSHOP_CODE ?? ''"], {
      cwd: dir,
      env,
      encoding: "utf8",
    }).trim();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("npm run mock reads WORKSHOP_CODE from .env", () => {
  assert.equal(workshopCodeSeenByMock("WORKSHOP_CODE=helpme\n"), "helpme");
});

test("npm run mock still starts without a .env file", () => {
  assert.equal(workshopCodeSeenByMock(undefined), "");
});
