import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { mkdir, open, unlink } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { existingFile, safePath, writeAction } from "./init.mjs";
import { validateDoitifyEndpoint } from "./opencode.mjs";

const scope = "gateway:inference";
const digest = (value) => createHash("sha256").update(value).digest("hex");
const profiles = { [scope]: "gateway", read: "events", write: "development" };

function httpsURL(value, origin) {
  return validateDoitifyEndpoint(value, { origin, allowQuery: true });
}

function callbackPage(accepted) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <title>Doitify · ${accepted ? "Authorization received" : "Authorization cancelled"}</title>
  <style>
    :root { color-scheme: light dark; font-family: system-ui, sans-serif; }
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; min-height: 100dvh; display: grid; place-items: center; padding: 24px; background: Canvas; color: CanvasText; }
    main { width: min(100%, 440px); text-align: center; padding: 36px 28px; border: 1px solid GrayText; border-radius: 20px; }
    .brand { font-size: 18px; font-weight: 750; letter-spacing: -.03em; }
    .icon { display: grid; place-items: center; width: 64px; height: 64px; margin: 32px auto 20px; border: 2px solid currentColor; border-radius: 50%; }
    h1 { font-size: 25px; line-height: 1.3; margin: 0 0 12px; }
    p { line-height: 1.6; margin: 0; }
    .hint { margin-top: 28px; padding-top: 20px; border-top: 1px solid GrayText; font-size: 14px; }
  </style>
</head>
<body>
  <main>
    <div class="brand">Doitify</div>
    <div class="icon" aria-hidden="true">
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="${accepted ? "m5 12 4 4L19 6" : "m6 6 12 12M18 6 6 18"}"/>
      </svg>
    </div>
    <h1>${accepted ? "Authorization received" : "Authorization cancelled"}</h1>
    <p>${accepted ? "Your browser authorization is complete. Return to your terminal to finish connecting Doitify." : "Return to your terminal if you want to try connecting again."}</p>
    <p class="hint">You can safely close this tab.</p>
  </main>
</body>
</html>`;
}

async function jsonRequest(fetcher, url, options = {}) {
  const response = await fetcher(url, { ...options, redirect: "error", signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`Doitify authorization request failed (${response.status}).`);
  return response.json();
}

function tokenFields(result, requestedScope = scope) {
  const validAccess = typeof result.access_token === "string" && (requestedScope === scope
    ? result.access_token.startsWith("dtg_") : result.access_token.split(".").length === 3);
  if (result.scope !== requestedScope || result.token_type?.toLowerCase() !== "bearer" ||
      !validAccess ||
      typeof result.refresh_token !== "string" || !result.refresh_token ||
      !Number.isFinite(result.expires_in) || result.expires_in <= 0) {
    throw new Error("Invalid Doitify OAuth response.");
  }
  return {
    accessToken: result.access_token,
    refreshToken: result.refresh_token,
    expiresAt: Date.now() + result.expires_in * 1000,
    scope: requestedScope,
  };
}

export async function credentialPath(target, baseURL, home = homedir(), profile = "gateway") {
  const root = await safePath(target);
  if (!Object.values(profiles).includes(profile)) throw new Error("Invalid credential profile.");
  return path.join(home, ".config", "doitify", profile, `${digest(`${root}\n${baseURL}`)}.json`);
}

async function storeCredential(file, credential, previous) {
  await safePath(file);
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  await writeAction({ destination: file, previous, content: Buffer.from(JSON.stringify(credential)) });
}

function parseCredential(file, previous) {
  if (!previous) throw new Error("Doitify Gateway is not connected; run provider login.");
  if (process.platform !== "win32" && (previous.mode & 0o077)) throw new Error(`Credential file is not private: ${file}`);
  const record = JSON.parse(previous.content.toString("utf8"));
  if (!record.accessToken || !record.refreshToken || !record.clientId || !record.tokenEndpoint ||
      !Number.isFinite(record.expiresAt)) throw new Error("Invalid saved Gateway credential.");
  return record;
}

export async function getAccessToken({ target, baseURL, home, fetcher = fetch, requestedScope = scope, issuerURL = baseURL, requireUnlimited = false }) {
  if (!Object.hasOwn(profiles, requestedScope)) throw new Error("Invalid Doitify authorization scope.");
  const file = await credentialPath(target, baseURL, home, profiles[requestedScope]);
  let previous = await existingFile(file);
  let record = parseCredential(file, previous);
  if (requireUnlimited && record.walletLimit !== null) throw new Error("Reconnect to remove the previous session spending limit.");
  if ((record.scope ?? scope) !== requestedScope) throw new Error("Saved authorization scope does not match.");
  const issuerOrigin = httpsURL(issuerURL).origin;
  httpsURL(record.tokenEndpoint, issuerOrigin);
  if (record.expiresAt > Date.now() + 60000) return record.accessToken;
  const lockPath = `${file}.lock`;
  let lock;
  try {
    lock = await open(lockPath, "wx", 0o600);
  } catch (error) {
    if (error.code === "EEXIST") throw new Error("Another Gateway refresh is running; retry this request.");
    throw error;
  }
  try {
    previous = await existingFile(file);
    record = parseCredential(file, previous);
    if (requireUnlimited && record.walletLimit !== null) throw new Error("Reconnect to remove the previous session spending limit.");
    if ((record.scope ?? scope) !== requestedScope) throw new Error("Saved authorization scope does not match.");
    if (record.expiresAt > Date.now() + 60000) return record.accessToken;
    const tokenEndpoint = httpsURL(record.tokenEndpoint, issuerOrigin);
    const result = await jsonRequest(fetcher, tokenEndpoint, {
      method: "POST",
      body: new URLSearchParams({ grant_type: "refresh_token", client_id: record.clientId, refresh_token: record.refreshToken }),
    });
    const updated = { ...record, ...tokenFields(result, requestedScope) };
    await storeCredential(file, updated, previous);
    return updated.accessToken;
  } finally {
    await lock.close();
    await unlink(lockPath);
  }
}

export async function authorizeGateway({
  baseURL, target, wallet, chooseWallet, home, showURL, fetcher = fetch, requestedScope = scope, issuerURL = baseURL,
}) {
  if (!Object.hasOwn(profiles, requestedScope)) throw new Error("Invalid Doitify authorization scope.");
  const endpoint = httpsURL(baseURL);
  const origin = httpsURL(issuerURL).origin;
  const metadata = await jsonRequest(fetcher, `${origin}/.well-known/oauth-authorization-server`);
  const authorize = httpsURL(metadata.authorization_endpoint, origin);
  const tokenEndpoint = httpsURL(metadata.token_endpoint, origin);
  const registration = httpsURL(metadata.registration_endpoint, origin);
  const verifier = randomBytes(32).toString("base64url");
  const state = randomBytes(32).toString("base64url");
  let complete;
  const callback = new Promise((resolve) => { complete = resolve; });
  const server = createServer((request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    if (request.method !== "GET" || url.pathname !== "/callback" || url.searchParams.get("state") !== state) {
      response.writeHead(400).end("Invalid authorization callback.");
      return;
    }
    const code = url.searchParams.get("code");
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
    response.end(callbackPage(Boolean(code)));
    complete(code);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  let timer;
  try {
    const redirectURI = `http://127.0.0.1:${server.address().port}/callback`;
    const client = await jsonRequest(fetcher, registration, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: `Doitify CLI ${profiles[requestedScope]}`, redirect_uris: [redirectURI],
        grant_types: ["authorization_code", "refresh_token"], response_types: ["code"],
        token_endpoint_auth_method: "none", scope: requestedScope,
      }),
    });
    if (typeof client.client_id !== "string" || !client.client_id) throw new Error("Invalid OAuth client registration.");
    authorize.search = new URLSearchParams({
      response_type: "code", client_id: client.client_id, redirect_uri: redirectURI, scope: requestedScope, state,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256",
    });
    showURL(authorize.href);
    const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve(null), 300000); });
    const code = await Promise.race([callback, timeout]);
    if (!code) throw new Error("Doitify authorization cancelled or timed out.");
    const result = await jsonRequest(fetcher, tokenEndpoint, {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "authorization_code", client_id: client.client_id, code,
        redirect_uri: redirectURI, code_verifier: verifier,
      }),
    });
    const credential = { clientId: client.client_id, tokenEndpoint: tokenEndpoint.href, ...tokenFields(result, requestedScope) };
    if (requestedScope === scope) {
      if (chooseWallet) {
        const { boards } = await jsonRequest(fetcher, `${endpoint.href.replace(/\/$/, "")}/boards`, {
          headers: { Authorization: `Bearer ${credential.accessToken}` },
        });
        wallet = await chooseWallet(boards);
        if (!wallet) return null;
      }
      await jsonRequest(fetcher, `${endpoint.href.replace(/\/$/, "")}/wallet`, {
        method: "POST", headers: { Authorization: `Bearer ${credential.accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify(wallet),
      });
      credential.walletLimit = wallet.maxCostMicroUnits ?? null;
    }
    const file = await credentialPath(target, baseURL, home, profiles[requestedScope]);
    const previous = await existingFile(file);
    if (previous) parseCredential(file, previous);
    await storeCredential(file, credential, previous);
    return credential.accessToken;
  } finally {
    clearTimeout(timer);
    server.close();
  }
}
