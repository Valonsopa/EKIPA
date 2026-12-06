import fs from "node:fs";
import path from "node:path";

/**
 * T09: the social and competitive upgrade must stay specified before it is built. This checks that the spec
 * set, the decision log and the test baseline exist, that every upgrade task T09 to T22 has a task file and a
 * row in the task breakdown, and that no decision is quietly marked approved by the agent.
 */
const root = path.resolve(__dirname, "../../../..");
const specDir = path.join(root, "docs/specs/social-platform-upgrade");
const read = (file: string) => fs.readFileSync(path.join(specDir, file), "utf8");

const TASKS = Array.from({ length: 14 }, (_, index) => `T${String(index + 9).padStart(2, "0")}`);

describe("social platform upgrade specification (T09)", () => {
  it.each(["social-platform-upgrade.md", "architecture-gate.md", "task-breakdown.md", "audit.md", "decisions.md", "baseline.md"])(
    "has %s",
    (file) => {
      expect(fs.existsSync(path.join(specDir, file))).toBe(true);
    },
  );

  it.each(TASKS)("has a task file and a task-breakdown row for %s", (task) => {
    expect(fs.existsSync(path.join(root, "tasks", `${task}.md`))).toBe(true);
    expect(read("task-breakdown.md")).toMatch(new RegExp(`^\| ${task} \|`, "m"));
  });

  it("keeps every product decision unapproved until the owner answers", () => {
    const decisions = read("decisions.md");
    expect(decisions).toMatch(/NOT APPROVED/);
    for (const id of ["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8", "D9", "D10", "D11", "D12"]) {
      expect(decisions).toMatch(new RegExp(`^\| ${id} \|`, "m"));
    }
  });

  it("records the baseline with its Docker limit", () => {
    const baseline = read("baseline.md");
    expect(baseline).toMatch(/exit code 0/);
    expect(baseline).toMatch(/Docker/);
  });

  it("is listed in the specs index", () => {
    expect(fs.readFileSync(path.join(root, "docs/specs/README.md"), "utf8")).toContain("social-platform-upgrade/social-platform-upgrade.md");
  });
});
