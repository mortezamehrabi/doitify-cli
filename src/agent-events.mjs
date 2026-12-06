import { mkdir, open, unlink } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { credentialPath } from "./provider-auth.mjs";
import { existingFile, writeAction } from "./init.mjs";
import { validateDoitifyEndpoint } from "./opencode.mjs";

const kinds = new Set(["task-assigned", "task-message", "mention", "direct-message", "direct-mention", "review-feedback", "priority-changed", "qc-result"]);

export function eventBaseURL(value) {
  return validateDoitifyEndpoint(value).href.replace(/\/$/, "");
}

async function journalPath(target, baseURL, home) {
  return `${await credentialPath(target, baseURL, home, "events")}.inbox`;
}

export function eventAccountId(token) {
  try {
    const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    if (!/^[0-9a-fA-F]{24}$/.test(claims._id) || !claims.scp?.includes("read")) throw new Error();
    return claims._id.toLowerCase();
  } catch {
    throw new Error("Invalid read-only Doitify event credential.");
  }
}

export async function savedEventAccount({ target, baseURL, home }) {
  const file = await credentialPath(target, baseURL, home, "events");
  const previous = await existingFile(file);
  if (!previous) throw new Error("Doitify event feed is not connected.");
  return eventAccountId(JSON.parse(previous.content.toString("utf8")).accessToken);
}

export async function readEventJournal({ target, baseURL, home, accountId }) {
  if (!/^[0-9a-fA-F]{24}$/.test(accountId)) throw new Error("Invalid event account.");
  const file = `${await journalPath(target, baseURL, home)}-${accountId}`;
  const previous = await existingFile(file);
  const journal = previous ? JSON.parse(previous.content.toString("utf8")) : { cursor: 0, notices: [] };
  if (!Number.isSafeInteger(journal.cursor) || journal.cursor < 0 || !Array.isArray(journal.notices)) {
    throw new Error("Invalid local event journal.");
  }
  return { file, previous, journal };
}

function normalizeEvent(notice) {
  if (!notice || !Number.isSafeInteger(notice.sequence) || notice.sequence < 1 ||
      typeof notice.eventId !== "string" || !notice.eventId || notice.eventId.length > 180 ||
      !kinds.has(notice.kind)) throw new Error("Invalid agent event.");
  const result = { sequence: notice.sequence, eventId: notice.eventId, kind: notice.kind };
  for (const key of ["boardId", "taskId", "subtaskId", "referenceId"]) {
    if (notice[key] != null && !/^[0-9a-fA-F]{24}$/.test(notice[key])) throw new Error("Invalid event reference.");
    result[key] = notice[key] ?? null;
  }
  result.at = typeof notice.at === "string" && notice.at.length <= 40 ? notice.at : null;
  if (notice.kind === "priority-changed") {
    if (!Number.isFinite(notice.priority)) throw new Error("Invalid event priority.");
    result.priority = notice.priority;
  }
  if (notice.kind === "qc-result") {
    if (!["Complete", "Reject"].includes(notice.qcResult)) throw new Error("Invalid QC result.");
    result.qcResult = notice.qcResult;
  }
  return result;
}

export async function recordAgentNotice(state, raw) {
  const notice = normalizeEvent(raw);
  if (notice.sequence <= state.journal.cursor) return false;
  if (notice.sequence !== state.journal.cursor + 1) throw new Error("Event history gap; review the last saved cursor.");
  const duplicate = state.journal.notices.some(item => item.eventId === notice.eventId);
  const journal = {
    cursor: notice.sequence,
    notices: duplicate ? state.journal.notices : [...state.journal.notices, notice].slice(-1000),
  };
  const content = Buffer.from(JSON.stringify(journal));
  await writeAction({ destination: state.file, previous: state.previous, content });
  state.previous = await existingFile(state.file);
  state.journal = journal;
  return !duplicate;
}

export async function readNoticeStream(response, onNotice) {
  if (!response.ok || !response.body || !response.headers.get("content-type")?.includes("text/event-stream")) {
    throw new Error(`Event stream unavailable (${response.status}).`);
  }
  let pending = "";
  const decoder = new TextDecoder();
  for await (const chunk of response.body) {
    pending += decoder.decode(chunk, { stream: true });
    let separator;
    while ((separator = pending.indexOf("\n\n")) >= 0) {
      const frame = pending.slice(0, separator);
      pending = pending.slice(separator + 2);
      const lines = frame.split("\n");
      const type = lines.find(line => line.startsWith("event: "))?.slice(7);
      const data = lines.filter(line => line.startsWith("data: ")).map(line => line.slice(6)).join("\n");
      if (type === "gap") throw new Error("Server event history no longer contains the saved cursor.");
      if (type === "notice") await onNotice(JSON.parse(data));
    }
    if (pending.length > 65536) throw new Error("Invalid event stream frame.");
  }
}

export async function watchAgentEvents({ baseURL, target, home, tokenProvider, onNotice, signal, fetcher = fetch }) {
  const endpoint = eventBaseURL(baseURL);
  let token = await tokenProvider();
  const accountId = eventAccountId(token);
  const state = await readEventJournal({ target, baseURL: endpoint, home, accountId });
  await mkdir(path.dirname(state.file), { recursive: true, mode: 0o700 });
  const lockPath = `${state.file}.lock`;
  let lock;
  try {
    lock = await open(lockPath, "wx", 0o600);
  } catch (error) {
    if (error.code === "EEXIST") throw new Error("Another event watcher owns this local journal.");
    throw error;
  }
  try {
    // Reload after acquiring the lock so a previously running watcher cannot
    // leave this process with an older cursor.
    Object.assign(state, await readEventJournal({ target, baseURL: endpoint, home, accountId }));
    let failures = 0;
    while (!signal?.aborted) {
      if (eventAccountId(token) !== accountId) throw new Error("Event authorization account changed.");
      try {
        const response = await fetcher(`${endpoint}/stream?after=${state.journal.cursor}`, {
          headers: { Authorization: `Bearer ${token}` }, redirect: "error",
          signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(75000)]) : AbortSignal.timeout(75000),
        });
        if ([401, 403].includes(response.status)) throw new Error("Event authorization rejected; reconnect your Doitify account.");
        await readNoticeStream(response, async notice => {
          if (await recordAgentNotice(state, notice)) onNotice(state.journal.notices.at(-1));
        });
        failures = 0;
      } catch (error) {
        if (signal?.aborted) return;
        if (/history|gap|authorization|Invalid|changed during/.test(error.message) || ++failures >= 5) throw error;
      }
      if (!signal?.aborted) await delay(1000, undefined, { signal }).catch(error => {
        if (!signal?.aborted) throw error;
      });
      if (!signal?.aborted) token = await tokenProvider();
    }
  } finally {
    await lock.close();
    await unlink(lockPath);
  }
}
