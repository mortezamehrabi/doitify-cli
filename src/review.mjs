import { existingFile } from "./init.mjs";

function records(value, name) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error(`${name} must be an array.`);
  const ids = new Set();
  for (const record of value) {
    if (!record || typeof record.id !== "string" || !record.id.trim() || ids.has(record.id)) {
      throw new Error(`${name} requires unique, nonempty record IDs.`);
    }
    ids.add(record.id);
  }
  return value;
}

function amount(value, name) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${name} must be a nonnegative safe integer.`);
  }
  return value;
}

export function summarizeReview(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Expected a review object.");
  const tasks = records(input.tasks, "tasks");
  const usage = records(input.usage, "usage");
  const knowledge = records(input.knowledge, "knowledge");
  const accepted = tasks.filter((task) => task.firstReview === "accepted").length;
  const rejected = tasks.filter((task) => task.firstReview === "rejected").length;
  for (const task of tasks) {
    if (task.firstReview != null && !["accepted", "rejected"].includes(task.firstReview)) {
      throw new Error("Invalid firstReview; use accepted, rejected or null.");
    }
  }
  const reviewed = accepted + rejected;
  const completed = tasks.filter(({ completed }) => completed === true).length;
  let effortMinutes = 0;
  let effortRecords = 0;
  for (const task of tasks) {
    if (task.effortMinutes == null) continue;
    effortMinutes = amount(effortMinutes + amount(task.effortMinutes, "effortMinutes"), "total effort");
    effortRecords++;
  }
  let knownCost = 0;
  let unknownCosts = 0;
  let sourcedCostMinor = 0;
  const missingCostSource = [];
  for (const item of usage) {
    if (item.costMinor == null) unknownCosts++;
    else {
      const cost = amount(item.costMinor, "costMinor");
      knownCost = amount(knownCost + cost, "total cost");
      if (typeof item.source === "string" && item.source.trim()) sourcedCostMinor += cost;
      else missingCostSource.push(item.id);
    }
  }
  const budget = input.budgetMinor == null ? null : amount(input.budgetMinor, "budgetMinor");
  if ((usage.length || budget !== null) && !/^[A-Z]{3}$/.test(input.currency ?? "")) {
    throw new Error("Specify a single three-letter currency for usage and budget.");
  }
  const groups = new Map();
  for (const entry of knowledge) {
    if (typeof entry.subject !== "string" || !entry.subject.trim() ||
        typeof entry.value !== "string" || !entry.value.trim()) {
      throw new Error("Knowledge entries require subject and value.");
    }
    const key = entry.subject.trim().toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  const duplicates = [];
  const conflicts = [];
  for (const entries of groups.values()) {
    const values = new Map();
    for (const entry of entries) {
      const key = entry.value.trim();
      if (!values.has(key)) values.set(key, []);
      values.get(key).push(entry.id);
    }
    for (const ids of values.values()) if (ids.length > 1) duplicates.push(ids);
    if (values.size > 1) conflicts.push(entries.map(({ id }) => id));
  }
  const stale = [];
  const invalidVerificationDate = [];
  const asOf = input.asOf === undefined ? null : typeof input.asOf === "string" ? Date.parse(input.asOf) : NaN;
  const maxAge = input.maxKnowledgeAgeDays === undefined ? null : amount(input.maxKnowledgeAgeDays, "maxKnowledgeAgeDays");
  if ((asOf !== null && !Number.isFinite(asOf)) || (maxAge !== null && asOf === null)) {
    throw new Error("Knowledge age checks require a valid asOf date.");
  }
  for (const entry of knowledge) {
    if (entry.verifiedAt == null) continue;
    const verified = typeof entry.verifiedAt === "string" ? Date.parse(entry.verifiedAt) : NaN;
    if (!Number.isFinite(verified) || (asOf !== null && verified > asOf)) {
      invalidVerificationDate.push(entry.id);
    } else if (maxAge !== null && (asOf - verified) / 86400000 > maxAge) {
      stale.push(entry.id);
    }
  }
  return {
    period: input.period ?? null,
    performance: {
      tasks: tasks.length, reviewed, accepted, rejected,
      firstReviewAcceptanceRate: reviewed ? accepted / reviewed : null,
      unknownFirstReview: tasks.length - reviewed,
      completed, effortMinutes, effortRecords,
    },
    cost: {
      currency: input.currency ?? null, knownCostMinor: knownCost, unknownCosts,
      sourcedCostMinor, missingCostSource,
      coverage: input.usageComplete === true ? "declared complete" : "not established",
      budgetMinor: budget,
      budgetStatus: budget === null ? "not set" : knownCost > budget ? "exceeded" :
        unknownCosts || !usage.length ? "unknown" : "within supplied budget",
      periodBudgetStatus: budget === null ? "not set" :
        sourcedCostMinor > budget ? "reported sourced costs exceed budget" :
        input.usageComplete !== true || unknownCosts || missingCostSource.length ? "unknown" :
        "within declared complete sourced usage",
    },
    knowledge: {
      duplicates, conflicts,
      stale, invalidVerificationDate,
      missingSource: knowledge.filter(({ source }) => typeof source !== "string" || !source.trim()).map(({ id }) => id),
      missingVerificationDate: knowledge.filter(({ verifiedAt }) =>
        typeof verifiedAt !== "string" || !Number.isFinite(Date.parse(verifiedAt))).map(({ id }) => id),
    },
  };
}

export async function reviewFile(file) {
  const existing = await existingFile(file);
  if (!existing) throw new Error("Review input file not found.");
  return summarizeReview(JSON.parse(existing.content.toString("utf8")));
}
