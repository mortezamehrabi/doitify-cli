import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { readEventJournal, readNoticeStream, watchAgentEvents } from "../src/agent-events.mjs";

const accountId = "000000000000000000000001";
const token = `test.${Buffer.from(JSON.stringify({ _id: accountId, scp: ["read"] })).toString("base64url")}.fixture`;
const baseURL = "https://example.test/api/agent-events";
const notice = (sequence, eventId) => ({ sequence, eventId, kind: "task-assigned", taskId: "000000000000000000000002" });
const frame = (event) => `event: notice\ndata: ${JSON.stringify(event)}\n\n`;

function stream(text) {
  const bytes = new TextEncoder().encode(text);
  return new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(bytes.slice(0, 13));
      controller.enqueue(bytes.slice(13));
      controller.close();
    },
  }), { headers: { "Content-Type": "text/event-stream" } });
}

test("watcher saves cursor before display, reconnects and ignores replayed events", async (t) => {
  const home = await mkdtemp(path.join(tmpdir(), "doitify-events-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const controller = new AbortController();
  const urls = [];
  const displayed = [];
  await watchAgentEvents({
    baseURL, target: home, home, signal: controller.signal,
    tokenProvider: async () => token,
    fetcher: async (url, options) => {
      urls.push(url);
      assert.equal(options.headers.Authorization, `Bearer ${token}`);
      return urls.length === 1
        ? stream(frame(notice(1, "first")) + frame(notice(1, "first")))
        : stream(frame(notice(1, "first")) + frame(notice(2, "second")));
    },
    onNotice(event) {
      displayed.push(event.eventId);
      if (event.sequence === 2) controller.abort();
    },
  });
  assert.deepEqual(urls, [`${baseURL}/stream?after=0`, `${baseURL}/stream?after=1`]);
  assert.deepEqual(displayed, ["first", "second"]);
  const { journal } = await readEventJournal({ target: home, baseURL, home, accountId });
  assert.equal(journal.cursor, 2);
  assert.deepEqual(journal.notices.map(event => event.eventId), ["first", "second"]);
  const other = await readEventJournal({ target: home, baseURL, home, accountId: "000000000000000000000003" });
  assert.equal(other.journal.cursor, 0);
});

test("expired recovery window is reported instead of silently advancing", async () => {
  await assert.rejects(
    () => readNoticeStream(stream('event: gap\ndata: {"earliest":100,"latest":200}\n\n'), () => {}),
    /history/,
  );
});
