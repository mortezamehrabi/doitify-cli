import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, writeFile, rm, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { developmentSnapshot, checkDevelopmentSource, publishDevelopmentVersion } from "../src/development-review.mjs";

test("review snapshot covers unstaged, untracked and deleted files without committing", async (t) => {
  const target = await mkdtemp(path.join(tmpdir(), "doitify-review-"));
  t.after(() => rm(target, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-C", target, ...args], { encoding: "utf8" }).trim();
  git("init", "-q");
  git("config", "user.email", "test@example.test");
  git("config", "user.name", "Review Test");
  await writeFile(path.join(target, "changed.js"), "before\n");
  await writeFile(path.join(target, "deleted.js"), "delete me\n");
  await writeFile(path.join(target, ".gitignore"), "ignored.txt\n");
  git("add", ".");
  git("commit", "-qm", "fixture");
  const initialCommit = git("rev-parse", "HEAD");
  await writeFile(path.join(target, "changed.js"), "after\n");
  await writeFile(path.join(target, "new.js"), "new file\n");
  await unlink(path.join(target, "deleted.js"));
  await writeFile(path.join(target, "ignored.txt"), "not included");
  const options = {
    target, files: ["changed.js", "new.js", "deleted.js"], scenario: "Review the change",
    checks: [{ name: "Manual review", status: "not-run" }],
  };
  const first = await developmentSnapshot(options);
  assert.match(first.diff, /\+after/);
  assert.match(first.diff, /\+new file/);
  assert.match(first.diff, /-delete me/);
  assert.equal(first.files.find(file => file.path === "deleted.js").sha256, null);
  assert.equal((await developmentSnapshot(options)).sourceDigest, first.sourceDigest);
  await writeFile(path.join(target, "new.js"), "different\n");
  assert.notEqual((await developmentSnapshot(options)).sourceDigest, first.sourceDigest);
  assert.equal(git("rev-parse", "HEAD"), initialCommit);
  await assert.rejects(() => developmentSnapshot({ ...options, files: ["ignored.txt"] }), /Ignored file/);
});

test("publishes a report once and rejects changed source", async (t) => {
  const target = await mkdtemp(path.join(tmpdir(), "doitify-report-"));
  t.after(() => rm(target, { recursive: true, force: true }));
  execFileSync("git", ["-C", target, "init", "-q"]);
  const file = path.join(target, "app.js");
  await writeFile(file, "first\n");
  const snapshot = await developmentSnapshot({ target, files: ["app.js"], scenario: "Review" });
  const messageId = "000000000000000000000003";
  const options = {
    target, snapshot, boardId: "000000000000000000000001", taskId: "000000000000000000000002",
    baseURL: "https://example.test/api/board/taskDevelopmentReview",
    tokenProvider: async () => "test-token",
    fetcher: async (url, request) => {
      assert(url.endsWith("/publish"));
      assert.deepEqual(JSON.parse(request.body), snapshot);
      return { ok: true, json: async () => ({ messageId }) };
    },
  };
  assert.equal((await publishDevelopmentVersion(options)).messageId, messageId);
  await writeFile(file, "changed\n");
  assert.equal(await checkDevelopmentSource({ target, snapshot }), false);
  await assert.rejects(() => publishDevelopmentVersion(options), /Source changed/);
});
