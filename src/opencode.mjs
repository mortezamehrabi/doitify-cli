const name = "doitify-start";
const command = {
  description: "Start or repair Doitify setup in this workspace",
  template: "{file:./.doitify/commands/doitify-start.md}",
};

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

export function validateDoitifyEndpoint(value, { origin, allowQuery = false } = {}) {
  const url = new URL(value);
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(url.protocol === "http:" && local)) ||
      url.username || url.password || url.hash || (!allowQuery && url.search) ||
      (origin && url.origin !== origin)) {
    throw new Error("Expected HTTPS or a local loopback HTTP endpoint without credentials.");
  }
  return url;
}

export function doitifyProviderConfig(catalog, baseURL) {
  const endpoint = validateDoitifyEndpoint(baseURL);
  const entries = catalog?.object === "list" && Array.isArray(catalog.data)
    ? catalog.data.filter((model) => model?.owned_by === "doitify").map((model) => ({
        key: model.id, displayName: model.display_name, billingMode: model.billing_mode ?? "doitify", isAvailable: true,
        context_window: model.context_window, max_output_tokens: model.max_output_tokens,
        capabilities: model.capabilities,
      }))
    : catalog?.status === true && Array.isArray(catalog.models) ? catalog.models : null;
  if (!entries) {
    throw new Error("Expected a successful Doitify model catalog.");
  }
  const models = new Map();
  for (const model of entries) {
    const custom = model?.billingMode === "byok" && typeof model.key === "string" && model.key.startsWith("byok:");
    if ((!custom && model?.billingMode !== "doitify") || model.isAvailable !== true || model.deactivated) continue;
    if (typeof model.key !== "string" || !model.key.trim() || models.has(model.key)) {
      throw new Error("Expected unique nonempty model keys.");
    }
    // Older gateways omit limits; current gateways publish them for every model.
    const context = model.context_window ?? 128000;
    const output = model.max_output_tokens ?? 32768;
    if (!Number.isSafeInteger(context) || !Number.isSafeInteger(output) || output <= 0 || output >= context) {
      throw new Error(`Invalid token limits for ${model.key}.`);
    }
    models.set(model.key, {
      name: model.displayName || model.key,
      capabilities: {
        input: custom && model.capabilities?.vision === true ? ["text", "image"] : ["text"],
        output: ["text"],
        ...(custom ? { tools: model.capabilities?.tools === true } : {}),
      },
      limit: { context, output },
    });
  }
  return {
    providers: {
      doitify: {
        name: "Doitify",
        env: ["DOITIFY_GATEWAY_TOKEN"],
        package: "@opencode/ai/providers/openai-compatible",
        settings: { baseURL: endpoint.href.replace(/\/$/, "") },
        compatibility: { maxTokensField: "max_tokens", streamUsage: true },
        models: Object.fromEntries(models),
      },
    },
  };
}

export function readOpenCodeConfig(content) {
  const text = content.toString("utf8");
  if (!Buffer.from(text).equals(content)) throw new Error("Expected UTF-8 configuration");
  // Keep offsets intact so insertion does not rewrite comments or formatting.
  const json = text.replace(/"(?:\\.|[^"\\])*"|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g, (token) =>
    token.startsWith('"') ? token : token.replace(/[^\r\n]/g, " "),
  ).replace(/"(?:\\.|[^"\\])*"|,(?=\s*[}\]])/g, (token) => token === "," ? " " : token);
  const config = JSON.parse(json);
  if (!isObject(config) || (Object.hasOwn(config, "commands") && !isObject(config.commands))) {
    throw new Error("Expected a configuration object with an optional commands object");
  }
  return { text, json, config };
}

export function doitifyCommandStatus({ config }) {
  if (!Object.hasOwn(config.commands ?? {}, name)) return null;
  return config.commands[name]?.template === command.template ? "configured" : "custom";
}

export function openCodeCommandContent(existing) {
  if (!existing) return Buffer.from(`${JSON.stringify({ commands: { [name]: command } }, null, 2)}\n`);

  const { text, json, config } = existing;
  let opening = json.indexOf("{");
  if (config.commands) {
    let depth = 0;
    const tokens = [...json.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:]/g)];
    for (const [index, [token]] of tokens.entries()) {
      if (token === "{" || token === "[") depth++;
      if (token === "}" || token === "]") depth--;
      if (depth === 1 && token.startsWith('"') && tokens[index + 1]?.[0] === ":" &&
          JSON.parse(token) === "commands") {
        opening = tokens[index + 2].index;
      }
    }
  }
  const [key, value] = config.commands ? [name, command] : ["commands", { [name]: command }];
  const indentation = config.commands ? "    " : "  ";
  const comma = Object.keys(config.commands ?? config).length ? "," : "";
  const newline = text.includes("\r\n") ? "\r\n" : "\n";
  const entry = `${indentation}${JSON.stringify(key)}: ${JSON.stringify(value)}${comma}`;
  return Buffer.from(`${text.slice(0, opening + 1)}${newline}${entry}${newline}${text.slice(opening + 1)}`);
}

function objectRange(json, parents) {
  const tokens = [...json.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:]/g)];
  let start = tokens.findIndex(([token]) => token === "{");
  for (const key of parents) {
    let depth = 0;
    let found = -1;
    for (let index = start; index < tokens.length; index++) {
      const [token] = tokens[index];
      if (token === "{" || token === "[") depth++;
      if (token === "}" || token === "]") depth--;
      if (!depth) break;
      if (depth === 1 && token.startsWith('"') && JSON.parse(token) === key &&
          tokens[index + 1]?.[0] === ":" && tokens[index + 2]?.[0] === "{") {
        found = index + 2;
        break;
      }
    }
    if (found < 0) throw new Error(`Expected an object for ${key}.`);
    start = found;
  }
  let depth = 0;
  for (let index = start; index < tokens.length; index++) {
    const [token] = tokens[index];
    if (token === "{" || token === "[") depth++;
    if (token === "}" || token === "]") depth--;
    if (!depth) return [tokens[start].index, tokens[index].index + 1];
  }
  throw new Error("Invalid configuration object.");
}

export function openCodeProviderContent(existing, fragment, { allowEndpointChange = false } = {}) {
  if (!existing) return Buffer.from(`${JSON.stringify(fragment, null, 2)}\n`);
  const { text, json, config } = existing;
  const provider = fragment.providers.doitify;
  const providers = config.providers;
  if (providers !== undefined && !isObject(providers)) throw new Error("Expected a providers object.");
  const previous = providers?.doitify;
  if (previous !== undefined) {
    if (!isObject(previous) || previous.package !== provider.package ||
        (!allowEndpointChange && previous.settings?.baseURL !== provider.settings.baseURL) ||
        !previous.env?.includes("DOITIFY_GATEWAY_TOKEN") || !isObject(previous.models)) {
      throw new Error("Existing Doitify provider is not managed by this configuration.");
    }
    const models = Object.fromEntries(Object.entries(provider.models).map(([key, value]) =>
      [key, { ...previous.models[key], ...value }]));
    const [start, end] = objectRange(json, ["providers", "doitify", "models"]);
    const edits = [{ start, end, value: JSON.stringify(models) }];
    if (previous.settings?.baseURL !== provider.settings.baseURL) {
      const [settingsStart, settingsEnd] = objectRange(json, ["providers", "doitify", "settings"]);
      const tokens = [...json.slice(settingsStart, settingsEnd).matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:]/g)];
      let depth = 0;
      let found;
      for (const [index, [token]] of tokens.entries()) {
        if (token === "{" || token === "[") depth++;
        if (token === "}" || token === "]") depth--;
        if (depth === 1 && token === '"baseURL"' && tokens[index + 1]?.[0] === ":" && tokens[index + 2]?.[0].startsWith('"')) {
          const value = tokens[index + 2];
          found = { start: settingsStart + value.index, end: settingsStart + value.index + value[0].length, value: JSON.stringify(provider.settings.baseURL) };
          break;
        }
      }
      if (!found) throw new Error("Existing Doitify endpoint cannot be updated safely.");
      edits.push(found);
    }
    let updated = text;
    for (const edit of edits.sort((left, right) => right.start - left.start)) {
      updated = `${updated.slice(0, edit.start)}${edit.value}${updated.slice(edit.end)}`;
    }
    return Buffer.from(updated);
  }
  const [opening] = objectRange(json, providers ? ["providers"] : []);
  const key = providers ? "doitify" : "providers";
  const value = providers ? provider : fragment.providers;
  const newline = text.includes("\r\n") ? "\r\n" : "\n";
  const comma = Object.keys(providers ?? config).length ? "," : "";
  return Buffer.from(`${text.slice(0, opening + 1)}${newline}  ${JSON.stringify(key)}: ${JSON.stringify(value)}${comma}${newline}${text.slice(opening + 1)}`);
}
