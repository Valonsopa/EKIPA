// Runs every automatic check in order and stops at the first failure.
// Works on Windows and Linux: each step is run through the platform shell.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const steps = [
  { name: "Type check (mobile and admin)", command: "npm run typecheck" },
  { name: "Phone app tests (Jest)", command: "npm test --workspace @ekipa/mobile" },
  { name: "Admin site tests (Jest)", command: "npm test --workspace @ekipa/admin" },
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

const allPassed = results.length === steps.length && results.every((entry) => entry.passed);
process.exit(allPassed ? 0 : 1);
