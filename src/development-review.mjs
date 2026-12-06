import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { existingFile, safePath } from "./init.mjs";
import { validateDoitifyEndpoint } from "./opencode.mjs";

const execute = promisify(execFile);
const hash = (value) => createHash("sha256").update(value).digest("hex");

async function git(target, args, allowedExitCodes = []) {
  try {
    const globalOptions = args[0] === "check-ignore" ? [] : ["--literal-pathspecs"];
    const result = await execute("git", [...globalOptions, "-C", target, ...args], {
      encoding: "utf8", maxBuffer: 1024 * 1024,
    });
    return { code: 0, stdout: result.stdout };
  } catch (error) {
    if (!allowedExitCodes.includes(error.code)) throw new Error(`Git ${args[0]} failed.`);
    return { code: error.code, stdout: error.stdout ?? "" };
  }
}

export async function developmentSnapshot({ target = process.cwd(), files, scenario, sessionId = "", checks = [] }) {
  target = await safePath(target);
  if (!Array.isArray(files) || !files.length || files.length > 100 || typeof scenario !== "string" || !scenario.trim()) {
    throw new Error("Select 1–100 files and describe how to review the change.");
  }
  if (scenario.length > 4000 || sessionId.length > 200 || checks.length > 20) throw new Error("Review details exceed the size limit.");
  const root = (await git(target, ["rev-parse", "--show-toplevel"])).stdout.trim();
  const revision = await git(root, ["rev-parse", "--verify", "HEAD"], [128]);
  const base = revision.code === 0 ? revision.stdout.trim() : null;
  const selected = [...new Set(files.map((file) => {
    const relative = path.relative(root, path.resolve(target, file)).split(path.sep).join("/");
    if (!relative || relative === ".." || relative.startsWith("../") || path.isAbsolute(relative) ||
        relative.split("/").includes(".git")) throw new Error("Select files within the Git workspace.");
    return relative;
  }))].sort();
  const manifest = [];
  const tracked = [];
  const newDiffs = [];
  for (const relative of selected) {
    const local = await existingFile(path.join(root, relative));
    const inHead = base && (await git(root, ["cat-file", "-e", `${base}:${relative}`], [128])).code === 0;
    const inIndex = (await git(root, ["ls-files", "--error-unmatch", "--", relative], [1])).code === 0;
    if (!local && !inHead && !inIndex) throw new Error(`Selected file does not exist: ${relative}`);
    if (local && !inHead && !inIndex && (await git(root, ["check-ignore", "-q", "--", `./${relative}`], [1])).code === 0) {
      throw new Error(`Ignored file cannot be included: ${relative}`);
    }
    manifest.push({ path: relative, status: local ? "present" : "deleted", sha256: local ? hash(local.content) : null });
    if (base && (inHead || inIndex)) tracked.push(relative);
    else if (local) {
      const result = await git(root, ["diff", "--no-index", "--no-color", "--no-ext-diff", "--no-textconv", "--", "/dev/null", relative], [1]);
      newDiffs.push(result.stdout);
    }
  }
  const trackedDiff = tracked.length
    ? (await git(root, ["diff", "--no-color", "--no-ext-diff", "--no-textconv", base, "--", ...tracked])).stdout
    : "";
  const diff = [trackedDiff, ...newDiffs].join("");
  if (Buffer.byteLength(diff, "utf8") > 64000) throw new Error("Review diff exceeds 64 KB; select a smaller change.");
  // Detect a file edited while its diff was being generated.
  for (const file of manifest) {
    const current = await existingFile(path.join(root, file.path));
    if ((current ? hash(current.content) : null) !== file.sha256) {
      throw new Error(`File changed while preparing the review: ${file.path}`);
    }
  }
  const sourceDigest = hash(JSON.stringify({ base, files: manifest, diff }));
  return { sourceDigest, files: manifest, diff, scenario: scenario.trim(), sessionId, checks };
}

export function reviewBaseURL(value) {
  return validateDoitifyEndpoint(value).href.replace(/\/$/, "");
}

function reviewId(value) {
  if (typeof value !== "string" || !/^[0-9a-fA-F]{24}$/.test(value)) throw new Error("Invalid review identifier.");
  return value.toLowerCase();
}

function validateManifest(snapshot) {
  if (!snapshot || !/^[0-9a-f]{64}$/.test(snapshot.sourceDigest) ||
      !Array.isArray(snapshot.files) || !snapshot.files.length || snapshot.files.length > 100) {
    throw new Error("Invalid development snapshot.");
  }
  const paths = new Set();
  for (const file of snapshot.files) {
    if (typeof file.path !== "string" || !file.path || path.isAbsolute(file.path) ||
        file.path.includes("\\") || file.path.split("/").some(part => ["", ".", "..", ".git"].includes(part)) ||
        paths.has(file.path) || !["present", "deleted"].includes(file.status) ||
        (file.status === "present" ? !/^[0-9a-f]{64}$/.test(file.sha256) : file.sha256 !== null)) {
      throw new Error("Invalid development snapshot manifest.");
    }
    paths.add(file.path);
  }
}

export async function checkDevelopmentSource({ target = process.cwd(), snapshot }) {
  validateManifest(snapshot);
  const root = (await git(await safePath(target), ["rev-parse", "--show-toplevel"])).stdout.trim();
  for (const file of snapshot.files) {
    try {
      const current = await existingFile(path.join(root, file.path));
      if ((current ? hash(current.content) : null) !== file.sha256) return false;
    } catch {
      return false;
    }
  }
  return true;
}

async function reviewRequest(url, token, body, fetcher, signal) {
  const response = await fetcher(url, {
    method: "POST", redirect: "error",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Development review request rejected (${response.status}).`);
  return response.json();
}

export async function publishDevelopmentVersion({ baseURL, boardId, taskId, target, snapshot, tokenProvider, fetcher = fetch, signal }) {
  if (!await checkDevelopmentSource({ target, snapshot })) throw new Error("Source changed; create a new snapshot before publishing.");
  const url = `${reviewBaseURL(baseURL)}/${reviewId(boardId)}/${reviewId(taskId)}/publish`;
  const result = await reviewRequest(url, await tokenProvider(), snapshot, fetcher, signal);
  return { messageId: reviewId(String(result.messageId)) };
}
