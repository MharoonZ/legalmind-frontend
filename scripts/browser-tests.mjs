import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL("../", import.meta.url));
const result = spawnSync(process.execPath, [require.resolve("@playwright/test/cli"), ...process.argv.slice(2)], {
  cwd: root,
  env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: path.join(root, ".browsers"), NEXT_TELEMETRY_DISABLED: "1" },
  stdio: "inherit",
});
if (result.error) console.error("Browser test runner failed:", result.error.message);
process.exit(result.status ?? 1);
