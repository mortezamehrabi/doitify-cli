import { test } from "node:test";
import assert from "node:assert/strict";
import { doitifyProviderConfig } from "../src/opencode.mjs";
import { syncProvider, offerProviderSetup, startupProviderModels } from "../src/provider.mjs";
import { installGatewayPlugin } from "../src/provider-plugin.mjs";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";

test("provider fragment includes only active Doitify models", () => {
  const active = { key: "deepseek", displayName: "DeepSeek", billingMode: "doitify", isAvailable: true,
    context_window: 1048576, max_output_tokens: 393216 };
  const result = doitifyProviderConfig({
    status: true,
    models: [
      active,
      { ...active, key: "disabled", deactivated: true },
      { ...active, key: "unavailable", isAvailable: false },
      { ...active, key: "external", billingMode: "external" },
    ],
  }, "https://example.com/v1/");
  assert.deepEqual(result.providers.doitify.models, {
    deepseek: {
      name: "DeepSeek",
      capabilities: { input: ["text"], output: ["text"] },
      limit: { context: 1048576, output: 393216 },
    },
  });
  assert.equal(result.providers.doitify.settings.baseURL, "https://example.com/v1");
  assert.deepEqual(result.providers.doitify.env, ["DOITIFY_GATEWAY_TOKEN"]);
});

test("provider fragment rejects invalid catalog and credential-bearing endpoint", () => {
  assert.throws(() => doitifyProviderConfig({ status: false }, "https://example.com/v1"), /catalog/);
  assert.throws(() => doitifyProviderConfig({ status: true, models: [] }, "https://user:secret@example.com/v1"), /HTTPS/);
});

test("local gateway accepts loopback HTTP but rejects network HTTP", () => {
  const catalog = { object: "list", data: [] };
  assert.equal(doitifyProviderConfig(catalog, "http://127.0.0.1:5000/AI/gateway/v1").providers.doitify.settings.baseURL,
    "http://127.0.0.1:5000/AI/gateway/v1");
  assert.throws(() => doitifyProviderConfig(catalog, "http://example.com/v1"), /HTTPS/);
});

test("startup refresh replaces the inventory and retains the latest successful list offline", async () => {
  const cache = new Map();
  const storage = {
    get: async key => cache.get(key),
    set: async (key, value) => cache.set(key, value),
  };
  let inventory = ["first"];
  let calls = 0;
  const options = {
    target: "/project",
    baseURL: "https://example.com/AI/gateway/v1",
    storage,
    accessToken: async () => "test-token",
    fetcher: async (_url, { headers }) => {
      calls++;
      assert.equal(headers.Authorization, "Bearer test-token");
      if (inventory === null) throw new Error("Offline");
      return { ok: true, json: async () => ({
        object: "list", data: inventory.map(id => ({ id, owned_by: "doitify" })),
      }) };
    },
  };
  assert.deepEqual(Object.keys(await startupProviderModels(options)), ["first"]);
  inventory = ["second"];
  assert.deepEqual(Object.keys(await startupProviderModels(options)), ["second"]);
  inventory = null;
  assert.deepEqual(Object.keys(await startupProviderModels(options)), ["second"]);
  assert.equal(calls, 3);
  assert.equal(await startupProviderModels({ ...options, target: "/other" }), undefined);
});

test("custom models are discovered only live and a denied board clears the cached catalog", async () => {
  const customId = "byok:123456789012345678901234:12345678-1234-4123-8123-123456789abc";
  const cache = new Map();
  const options = {
    target: "/project",
    baseURL: "https://example.com/AI/gateway/v1",
    storage: { get: async (key) => cache.get(key), set: async (key, value) => cache.set(key, value) },
    accessToken: async () => "test-token",
    fetcher: async () => new Response(JSON.stringify({ object: "list", data: [
      { id: "managed", owned_by: "doitify" },
      { id: customId, owned_by: "doitify", billing_mode: "byok", capabilities: { vision: true, tools: false } },
    ] })),
  };
  const live = await startupProviderModels(options);
  assert.deepEqual(live[customId].capabilities, { tools: false, input: ["text", "image"], output: ["text"] });
  const offline = async () => { throw new Error("Offline"); };
  assert.deepEqual(Object.keys(await startupProviderModels({ ...options, fetcher: offline })), ["managed"]);
  assert.deepEqual(await startupProviderModels({
    ...options, fetcher: async () => new Response(null, { status: 403 }),
  }), {});
  assert.deepEqual(await startupProviderModels({ ...options, fetcher: offline }), {});
});

test("installer upgrades the previous managed authentication plugin", async (t) => {
  const target = await mkdtemp(path.join(tmpdir(), "doitify-plugin-"));
  t.after(() => rm(target, { recursive: true, force: true }));
  const baseURL = "https://example.com/AI/gateway/v1";
  const destination = await installGatewayPlugin(target, baseURL);
  const current = await readFile(destination, "utf8");
  const legacy = current
    .replace("Model, Plugin, Provider", "Plugin")
    .replace(/^import \{ startupProviderModels \}.*\n/m, "")
    .replace(/^    const inventory = await startupProviderModels.*\n/m, "")
    .replace(/      if \(inventory !== undefined\) \{[\s\S]*?\n      \}\n/, "")
    .replace(/    if \(inventory !== undefined\) \{[\s\S]*?\n    \}\n/, "");
  await writeFile(destination, legacy);
  await installGatewayPlugin(target, baseURL);
  assert.equal(await readFile(destination, "utf8"), current);
  await writeFile(destination, current + "// local customization\n");
  await assert.rejects(installGatewayPlugin(target, baseURL), /local changes/);
});

test("interactive setup connects only after wallet confirmation", async () => {
  const baseURL = "http://127.0.0.1:5000/AI/gateway/v1";
  const boardId = "123456789012345678901234";
  const answers = [true, baseURL, { scopeType: "board", boardId }];
  const result = await offerProviderSetup({
    target: "/project",
    defaultBaseURL: baseURL,
    select: async () => answers.shift(),
    ask: async () => assert.fail("Default setup should require no typing"),
    configured: async () => undefined,
    connect: async options => {
      assert.equal(options.baseURL, baseURL);
      const wallet = await options.chooseWallet([{ id: boardId, name: "Development" }]);
      assert.equal(wallet.scopeType, "board");
      assert.equal(wallet.boardId, boardId);
      assert.equal(wallet.maxCostMicroUnits, undefined);
      assert.equal(wallet.confirmed, true);
      return { models: ["deepseek"] };
    },
  });
  assert.equal(result.status, "connected");
  assert.equal(answers.length, 0);
});

test("interactive update reuses authorization and declining skips setup", async () => {
  const baseURL = "https://example.com/AI/gateway/v1";
  const answers = [true, baseURL];
  const result = await offerProviderSetup({
    target: "/project",
    select: async () => answers.shift(),
    configured: async () => baseURL,
    refresh: async options => {
      assert.equal(options.baseURL, baseURL);
      return { models: ["deepseek"] };
    },
  });
  assert.equal(result.status, "refreshed");
  assert.equal(answers.length, 0);
  assert.deepEqual(await offerProviderSetup({
    select: async () => false,
    configured: async () => assert.fail("Declined setup must not inspect configuration"),
  }), { status: "skipped" });
});

test("sync fetches gateway models and updates only the Doitify provider", async (t) => {
  const target = await mkdtemp(path.join(tmpdir(), "doitify-provider-"));
  t.after(() => rm(target, { recursive: true, force: true }));
  const destination = path.join(target, "opencode.jsonc");
  const original = `{\n  // keep my settings\n  "model": "other/default",\n  "providers": {"other": {"name": "Other"}}\n}\n`;
  await writeFile(destination, original);
  await mkdir(path.join(target, ".opencode"));
  const otherConfig = path.join(target, ".opencode", "opencode.json");
  const otherContent = '{"mcp":{"servers":{}}}';
  await writeFile(otherConfig, otherContent);
  let inventory = [{ id: "first", owned_by: "doitify", display_name: "First" }];
  const fetcher = async (url, options) => {
    assert.equal(url, "https://example.com/AI/gateway/v1/models");
    assert.equal(options.headers.Authorization, "Bearer test-token");
    assert.equal(options.redirect, "error");
    return { ok: true, json: async () => ({ object: "list", data: inventory }) };
  };
  const options = { baseURL: "https://example.com/AI/gateway/v1", target, token: "test-token", fetcher };
  await syncProvider(options);
  inventory = [{ id: "second", owned_by: "doitify", display_name: "Second" }];
  const result = await syncProvider(options);
  const text = await readFile(destination, "utf8");
  assert.deepEqual(result.models, ["second"]);
  assert(text.includes("// keep my settings"));
  assert(text.includes('"other": {"name": "Other"}'));
  assert(text.includes('"model": "other/default"'));
  assert(!text.includes("test-token"));
  assert(!text.includes('"first"'));
  assert.equal(await readFile(otherConfig, "utf8"), otherContent);
});
