import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeReview } from "../src/review.mjs";
import { mkdtemp, writeFile, rm, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

test("review counts distinct tasks, unknown costs and contradictory facts", () => {
  const report = summarizeReview({
    currency: "USD", budgetMinor: 200,
    tasks: [{ id: "1", firstReview: "accepted" }, { id: "2", firstReview: "rejected" }, { id: "3" }],
    usage: [{ id: "u1", costMinor: 100 }, { id: "u2" }],
    knowledge: [
      { id: "a", subject: "Deadline", value: "Monday", source: "charter", verifiedAt: "2026-12-01" },
      { id: "b", subject: " deadline ", value: "Monday" },
      { id: "c", subject: "Deadline", value: "Friday" },
    ],
  });
  assert.equal(report.performance.firstReviewAcceptanceRate, 0.5);
  assert.equal(report.performance.unknownFirstReview, 1);
  assert.equal(report.cost.knownCostMinor, 100);
  assert.equal(report.cost.budgetStatus, "unknown");
  assert.deepEqual(report.knowledge.duplicates, [["a", "b"]]);
  assert.deepEqual(report.knowledge.conflicts, [["a", "b", "c"]]);
  assert.deepEqual(report.knowledge.missingSource, ["b", "c"]);
});

test("review rejects duplicate IDs and invalid costs and does not guess acceptance", () => {
  assert.throws(() => summarizeReview({ tasks: [{ id: "x" }, { id: "x" }] }), /unique/);
  assert.throws(() => summarizeReview({ usage: [{ id: "x", costMinor: -1 }] }), /nonnegative/);
  assert.equal(summarizeReview({}).performance.firstReviewAcceptanceRate, null);
  assert.equal(summarizeReview({ currency: "USD", budgetMinor: 1, usage: [{ id: "x", costMinor: 2 }] }).cost.budgetStatus, "exceeded");
});

test("review CLI reads a snapshot from a path with spaces", async (t) => {
  const dir = await mkdtemp(path.join(await realpath(tmpdir()), "doitify review "));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const input = path.join(dir, "review.json");
  await writeFile(input, JSON.stringify({ currency: "USD", budgetMinor: 100, usage: [{ id: "x", costMinor: 20 }] }));
  const cli = fileURLToPath(new URL("../bin/doitify.mjs", import.meta.url));
  const report = JSON.parse(execFileSync(process.execPath, [cli, "review", "--input", input], { encoding: "utf8" }));
  assert.equal(report.cost.budgetStatus, "within supplied budget");
});

test("review separates sourced costs from unsupported totals and checks knowledge age", () => {
  const report = summarizeReview({
    currency: "USD", budgetMinor: 200, usageComplete: true,
    usage: [{ id: "receipt", costMinor: 100, source: "provider invoice 1" }, { id: "estimate", costMinor: 50 }],
    tasks: [{ id: "done", completed: true, effortMinutes: 15 }, { id: "open" }],
    asOf: "2026-12-05", maxKnowledgeAgeDays: 30,
    knowledge: [
      { id: "old", subject: "Policy", value: "A", verifiedAt: "2026-10-01" },
      { id: "future", subject: "Policy", value: "B", verifiedAt: "2027-01-01" },
    ],
  });
  assert.equal(report.cost.sourcedCostMinor, 100);
  assert.deepEqual(report.cost.missingCostSource, ["estimate"]);
  assert.equal(report.cost.periodBudgetStatus, "unknown");
  assert.equal(report.performance.completed, 1);
  assert.equal(report.performance.effortMinutes, 15);
  assert.equal(report.performance.effortRecords, 1);
  assert.deepEqual(report.knowledge.stale, ["old"]);
  assert.deepEqual(report.knowledge.invalidVerificationDate, ["future"]);
  assert.equal(summarizeReview({
    currency: "USD", budgetMinor: 200, usageComplete: true,
    usage: [{ id: "receipt", costMinor: 100, source: "invoice" }],
  }).cost.periodBudgetStatus, "within declared complete sourced usage");
});
