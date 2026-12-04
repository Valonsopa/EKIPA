// Runs every automatic check in order and stops at the first failure.
// Works on Windows and Linux: each step is run through the platform shell.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const steps = [
  { name: "Type check (mobile and admin)", command: "npm run typecheck" },
  { name: "Phone app tests (Jest)", command: "npm test --workspace @ekipa/mobile" },
  { name: "Admin site tests (Jest)", command: "npm test --workspace @ekipa/admin" },
  // The phone app must still bundle for Android (T08): the same step EAS Build runs before signing.
  { name: "Phone app Android export (Expo)", command: "npm run export:android --workspace @ekipa/mobile" },
  { name: "Server tests (Maven verify)", command: "mvn -B -f services/api/pom.xml verify" },
];

const results = [];

for (const step of steps) {
  console.log(`\n==> ${step.name}`);
  console.log(`    $ ${step.command}\n`);
  const result = spawnSync(step.command, {
    cwd: rootDir,
    shell: true,
    stdio: "inherit",
  });
  const failed = Boolean(result.error) || result.status !== 0;
  results.push({ name: step.name, passed: !failed });
  if (failed) {
    const reason = result.error ? result.error.message : `exit code ${result.status}`;
    console.error(`\n==> FAILED: ${step.name} (${reason})`);
    break;
  }
}

console.log("\n==> Summary");
for (const step of steps) {
  const result = results.find((entry) => entry.name === step.name);
  const status = result === undefined ? "NOT RUN" : result.passed ? "PASSED" : "FAILED";
  console.log(`    ${status.padEnd(8)} ${step.name}`);
}

// The real-PostgreSQL tests (Testcontainers) skip themselves when Docker is not running. Say so plainly,
// so a skipped run is never mistaken for a passed one. EKIPA_REQUIRE_POSTGRES_TESTS=true makes them mandatory.
function postgresTestCounts() {
  const reports = path.join(rootDir, "services", "api", "target", "surefire-reports");
  if (!fs.existsSync(reports)) return null;
  let tests = 0;
  let skipped = 0;
  for (const file of fs.readdirSync(reports)) {
    if (!/^TEST-app\.ekipa\.api\.postgres\..+\.xml$/.test(file)) continue;
    const head = fs.readFileSync(path.join(reports, file), "utf8").slice(0, 2000);
    const suite = head.match(/<testsuite\s[^>]*>/);
    if (!suite) continue;
    tests += Number(suite[0].match(/\stests="(\d+)"/)?.[1] ?? 0);
    skipped += Number(suite[0].match(/\sskipped="(\d+)"/)?.[1] ?? 0);
  }
  return { tests, skipped };
}

if (results.some((entry) => entry.name === "Server tests (Maven verify)")) {
  const counts = postgresTestCounts();
  if (counts === null || counts.tests === 0) {
    console.log("    WARNING  No PostgreSQL (Testcontainers) test results were found");
  } else if (counts.skipped > 0) {
    console.log(
      `    SKIPPED  PostgreSQL tests: ${counts.skipped} of ${counts.tests} skipped because Docker is not running`,
    );
  } else {
    console.log(`    PASSED   PostgreSQL tests: all ${counts.tests} ran on real PostgreSQL (Docker)`);
  }
}

const allPassed = results.length === steps.length && results.every((entry) => entry.passed);
process.exit(allPassed ? 0 : 1);
