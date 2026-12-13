import test from "node:test";
import { execFileSync } from "node:child_process";
test("release URLs and manifest stay synchronized", () => {
  execFileSync(process.execPath, ["scripts/stamp-release.mjs", "--check"], { cwd: new URL("../", import.meta.url) });
});
