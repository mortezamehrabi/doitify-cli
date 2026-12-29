import path from "node:path";
import { existingFile, safePath, writeAction } from "./init.mjs";
import { doitifyProviderConfig, openCodeProviderContent, readOpenCodeConfig } from "./opencode.mjs";
import { authorizeGateway, getAccessToken } from "./provider-auth.mjs";
import { installGatewayPlugin } from "./provider-plugin.mjs";

async function providerConfigFile(target) {
  const root = await safePath(target);
  const candidates = ["opencode.jsonc", "opencode.json", ".opencode/opencode.jsonc", ".opencode/opencode.json"];
  const existing = [];
  for (const relative of candidates) {
    const destination = path.join(root, relative);
    const previous = await existingFile(destination);
    if (previous) existing.push({ destination, previous });
  }
  const configured = existing.filter(({ previous }) =>
    Object.hasOwn(readOpenCodeConfig(previous.content).config.providers ?? {}, "doitify"));
  if (configured.length > 1) throw new Error("Doitify Provider is defined in multiple OpenCode configurations; keep a single definition.");
  return configured[0] ?? existing[0] ?? { destination: path.join(root, "opencode.json"), previous: null };
}

export async function configuredProviderEndpoint(target) {
  const { previous } = await providerConfigFile(target);
  return previous ? readOpenCodeConfig(previous.content).config.providers?.doitify?.settings?.baseURL : undefined;
}

export async function fetchProviderCatalog({ baseURL, token, fetcher = fetch }) {
  if (!token) throw new Error("Set DOITIFY_GATEWAY_TOKEN for this connection.");
  const endpoint = doitifyProviderConfig({ object: "list", data: [] }, baseURL).providers.doitify.settings.baseURL;
  const response = await fetcher(`${endpoint}/models`, {
    headers: { Authorization: `Bearer ${token}` },
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Object.assign(new Error(`Gateway catalog request failed (${response.status}).`), {
    status: response.status,
  });
  return doitifyProviderConfig(await response.json(), endpoint);
}

function managedModels(models) {
  // Saved connections are discovered per session, never written to project config or offline storage.
  return Object.fromEntries(Object.entries(models).filter(([id]) => !id.startsWith("byok:")));
}

export async function startupProviderModels({
  target, baseURL, storage, accessToken = getAccessToken, fetcher = fetch,
}) {
  const key = `models:${target}:${baseURL}`;
  let models;
  try {
    const token = await accessToken({ target, baseURL });
    const fragment = await fetchProviderCatalog({ baseURL, token, fetcher });
    models = fragment.providers.doitify.models;
  } catch (error) {
    if ([401, 402, 403].includes(error.status)) {
      await storage.set(key, {}).catch(() => {});
      return {};
    }
    // Keep the latest known inventory offline; absent cache leaves config intact.
    return await storage.get(key).catch(() => undefined);
  }
  await storage.set(key, managedModels(models)).catch(() => {});
  return models;
}

export async function syncProvider({ baseURL, target = process.cwd(), token, fetcher = fetch, allowEndpointChange = false }) {
  const fragment = await fetchProviderCatalog({ baseURL, token, fetcher });
  const { destination, previous } = await providerConfigFile(target);
  const models = fragment.providers.doitify.models;
  fragment.providers.doitify.models = managedModels(models);
  const content = openCodeProviderContent(previous ? readOpenCodeConfig(previous.content) : null, fragment, { allowEndpointChange });
  if (!previous || !previous.content.equals(content)) await writeAction({ destination, previous, content });
  return { path: destination, models: Object.keys(models) };
}

export async function connectProvider({ target, baseURL, wallet, chooseWallet, showURL, allowEndpointChange = false }) {
  const token = await authorizeGateway({ target, baseURL, wallet, chooseWallet, showURL });
  if (!token) return { status: "skipped" };
  const result = await syncProvider({ target, baseURL, token, allowEndpointChange });
  await installGatewayPlugin(target, baseURL);
  return result;
}

export async function refreshProvider({ target, baseURL }) {
  const token = await getAccessToken({ target, baseURL, requireUnlimited: true });
  const result = await syncProvider({ target, baseURL, token });
  await installGatewayPlugin(target, baseURL);
  return result;
}

export async function offerProviderSetup({
  target, defaultBaseURL, ask, select, print = console.log,
  configured = configuredProviderEndpoint, connect = connectProvider, refresh = refreshProvider,
}) {
  const confirm = prompt => select(prompt, [{ label: "Yes", value: true }, { label: "No", value: false }], 1);
  if (!await confirm("Connect or refresh the Doitify AI Provider in OpenCode?")) return { status: "skipped" };
  const existing = await configured(target);
  const suggested = existing || defaultBaseURL;
  const endpointChoices = [{ label: suggested, value: suggested }];
  if (defaultBaseURL && defaultBaseURL !== suggested) endpointChoices.push({ label: defaultBaseURL, value: defaultBaseURL });
  endpointChoices.push({ label: "Custom URL", value: null });
  const endpoint = await select("Gateway URL", endpointChoices);
  const entered = endpoint ?? (await ask("Custom Gateway URL: ")).trim();
  const baseURL = doitifyProviderConfig({ object: "list", data: [] }, entered).providers.doitify.settings.baseURL;
  const changing = Boolean(existing && existing !== baseURL);
  if (changing && !await confirm("Switch the existing Doitify Provider to this endpoint?")) return { status: "skipped" };
  if (existing && !changing) {
    try {
      const result = await refresh({ target, baseURL });
      return { status: "refreshed", ...result };
    } catch {
      if (!await confirm("Existing authorization needs to be renewed. Reconnect?")) return { status: "skipped" };
    }
  }
  const chooseWallet = async boards => {
    if (!Array.isArray(boards) || boards.some(board => !/^[0-9a-f]{24}$/i.test(board?.id))) {
      throw new Error("Invalid board list.");
    }
    const payer = await select("Choose AI wallet (pay per request from available balance)", [
      { label: "Personal wallet", value: { scopeType: "user" } },
      ...boards.map(board => ({
        label: `Board: ${String(board.name).replace(/[\u0000-\u001f\u007f-\u009f]/g, " ")}`,
        value: { scopeType: "board", boardId: board.id },
      })),
    ]);
    return { ...payer, confirmed: true };
  };
  const result = await connect({
    target, baseURL, chooseWallet,
    allowEndpointChange: changing,
    showURL: url => print(`Open this Doitify authorization URL in your browser:\n${url}`),
  });
  return { status: "connected", ...result };
}
