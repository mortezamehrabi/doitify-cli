import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, writeFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { authorizeGateway, credentialPath, getAccessToken } from "../src/provider-auth.mjs";
import { installGatewayPlugin } from "../src/provider-plugin.mjs";

test("OAuth callback uses PKCE, selects a wallet, and refreshes private credentials", async (t) => {
  const home = await mkdtemp(path.join(tmpdir(), "doitify-oauth-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const baseURL = "https://example.test/AI/gateway/v1";
  let authorization, callbackPromise, refreshCalls = 0;
  const token = (suffix) => ({
    scope: "gateway:inference", token_type: "Bearer", access_token: `dtg_${suffix}`,
    refresh_token: `refresh-${suffix}`, expires_in: 900,
  });
  const fetcher = async (input, options) => {
    const url = String(input);
    assert.equal(options.redirect, "error");
    let result;
    if (url.endsWith("/.well-known/oauth-authorization-server")) {
      result = {
        authorization_endpoint: "https://example.test/authorize",
        token_endpoint: "https://example.test/token",
        registration_endpoint: "https://example.test/register",
      };
    } else if (url.endsWith("/register")) {
      assert.equal(JSON.parse(options.body).scope, "gateway:inference");
      result = { client_id: "client" };
    } else if (url.endsWith("/token")) {
      if (options.body.get("grant_type") === "authorization_code") {
        assert.equal(options.body.get("code"), "test-code");
        assert.equal(createHash("sha256").update(options.body.get("code_verifier")).digest("base64url"),
          authorization.searchParams.get("code_challenge"));
        result = token("first");
      } else {
        refreshCalls++;
        assert.equal(options.body.get("refresh_token"), "refresh-first");
        result = token("second");
      }
    } else if (url.endsWith("/wallet")) {
      assert.equal(options.headers.Authorization, "Bearer dtg_first");
      assert.deepEqual(JSON.parse(options.body), { scopeType: "user", maxCostMicroUnits: 1000, confirmed: true });
      result = {};
    } else throw new Error(`Unexpected URL: ${url}`);
    return { ok: true, json: async () => result };
  };
  const options = { baseURL, target: home, home, fetcher };
  const access = await authorizeGateway({
    ...options, wallet: { scopeType: "user", maxCostMicroUnits: 1000, confirmed: true },
    showURL(url) {
      authorization = new URL(url);
      const callback = new URL(authorization.searchParams.get("redirect_uri"));
      callback.searchParams.set("code", "test-code");
      callback.searchParams.set("state", "wrong-state");
      callbackPromise = (async () => {
        assert.equal((await fetch(callback)).status, 400);
        callback.searchParams.set("state", authorization.searchParams.get("state"));
        assert.equal((await fetch(callback)).status, 200);
      })();
    },
  });
  await callbackPromise;
  assert.equal(access, "dtg_first");
  const file = await credentialPath(home, baseURL, home);
  if (process.platform !== "win32") assert.equal((await stat(file)).mode & 0o777, 0o600);
  assert.equal(await getAccessToken(options), "dtg_first");
  const record = JSON.parse(await readFile(file, "utf8"));
  await writeFile(file, JSON.stringify({ ...record, expiresAt: 0 }));
  assert.equal(await getAccessToken(options), "dtg_second");
  assert.equal(refreshCalls, 1);
  const plugin = await installGatewayPlugin(home, baseURL);
  const source = await readFile(plugin, "utf8");
  assert(source.includes('providerID: "doitify"'));
  assert(!source.includes("dtg_second"));
  assert(!source.includes("refresh-second"));
});

for (const [requestedScope, profile] of [["read", "events"], ["write", "development"]]) {
test(`${profile} authorization uses a separate ${requestedScope} credential without selecting a wallet`, async (t) => {
  const home = await mkdtemp(path.join(tmpdir(), "doitify-event-auth-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const baseURL = "https://api.example.test/api/agent-events";
  const issuerURL = "https://ai.example.test";
  const accessToken = `fixture.${Buffer.from(JSON.stringify({ _id: "000000000000000000000001", scp: [requestedScope] })).toString("base64url")}.signature`;
  let callbackPromise;
  const fetcher = async (input, options) => {
    const url = String(input);
    assert(url.startsWith(issuerURL));
    let result;
    if (url.endsWith("/.well-known/oauth-authorization-server")) result = {
      authorization_endpoint: `${issuerURL}/authorize`, token_endpoint: `${issuerURL}/token`, registration_endpoint: `${issuerURL}/register`,
    };
    else if (url.endsWith("/register")) {
      assert.equal(JSON.parse(options.body).scope, requestedScope);
      result = { client_id: "events-client" };
    } else if (url.endsWith("/token")) result = {
      scope: requestedScope, token_type: "Bearer", access_token: accessToken, refresh_token: "fixture-refresh", expires_in: 900,
    };
    else throw new Error("Unexpected event authorization request");
    return { ok: true, json: async () => result };
  };
  const options = { target: home, home, baseURL, issuerURL, requestedScope, fetcher };
  const token = await authorizeGateway({
    ...options,
    showURL(url) {
      const authorize = new URL(url);
      assert.equal(authorize.searchParams.get("scope"), requestedScope);
      const callback = new URL(authorize.searchParams.get("redirect_uri"));
      callback.searchParams.set("state", authorize.searchParams.get("state"));
      callback.searchParams.set("code", "fixture");
      callbackPromise = fetch(callback);
    },
  });
  assert.equal((await callbackPromise).status, 200);
  assert.equal(token, accessToken);
  assert.equal(await getAccessToken(options), accessToken);
  const file = await credentialPath(home, baseURL, home, profile);
  assert.equal(JSON.parse(await readFile(file, "utf8")).scope, requestedScope);
});
}
