import path from "node:path";
import { existingFile, safePath, writeAction } from "./init.mjs";

function renderGatewayPlugin(root, baseURL, moduleURL, catalogURL) {
  return `import { ${catalogURL ? "Model, Plugin, Provider" : "Plugin"} } from "@opencode/plugin";
import { getAccessToken } from ${JSON.stringify(moduleURL)};
${catalogURL ? `import { startupProviderModels } from ${JSON.stringify(catalogURL)};\n` : ""}
const target = ${JSON.stringify(root)};
const baseURL = ${JSON.stringify(baseURL)};
export default Plugin.define({
  id: "doitify.gateway",
  async setup(ctx) {
${catalogURL ? `    const inventory = await startupProviderModels({ target, baseURL, storage: ctx.storage });\n` : ""}    await ctx.provider.transform((editor) => {
      editor.update("doitify", (provider) => {
        provider.activation = "enabled";
        provider.settings = { ...provider.settings, apiKey: "doitify-oauth-managed" };
      });${catalogURL ? `
      if (inventory !== undefined) {
        const providerID = Provider.ID.make("doitify");
        const record = editor.get(providerID);
        const previous = record?.models;
        editor.models.set(providerID, Object.entries(inventory).map(([id, info]) => {
          const model = previous?.get(id) ?? Model.Info.default(providerID, Model.ID.make(id));
          return {
            ...model,
            name: info.name,
            package: model.package || record?.provider.package || "@opencode/ai/providers/openai-compatible",
            capabilities: { ...model.capabilities, ...info.capabilities },
            limit: { ...model.limit, ...info.limit },
          };
        }));
      }` : ""}
    });${catalogURL ? `
    if (inventory !== undefined) {
      await ctx.model.transform((editor) => {
        for (const model of editor.list("doitify")) {
          if (!Object.hasOwn(inventory, model.id)) editor.remove("doitify", model.id);
        }
      });
    }` : ""}
    await ctx.session.hook("http.request", async (event) => {
      if (event.request.url !== baseURL + "/chat/completions") {
        throw new Error("Doitify Gateway endpoint changed; reconnect before use.");
      }
      const token = await getAccessToken({ target, baseURL });
      event.request.headers.set("authorization", "Bearer " + token);
    }, { providerID: "doitify" });
  }
});
`;
}

export async function installGatewayPlugin(target, baseURL) {
  const root = await safePath(target);
  const destination = path.join(root, ".opencode", "plugins", "doitify-gateway", "index.js");
  const moduleURL = new URL("./provider-auth.mjs", import.meta.url).href;
  const catalogURL = new URL("./provider.mjs", import.meta.url).href;
  const source = renderGatewayPlugin(root, baseURL, moduleURL, catalogURL);
  const content = Buffer.from(source);
  const previous = await existingFile(destination);
  if (previous && !previous.content.equals(content)) {
    const text = previous.content.toString("utf8");
    const oldModule = text.match(/^import \{ getAccessToken \} from ("(?:\\.|[^"\\])*");$/m);
    const oldEndpoint = text.match(/^const baseURL = ("(?:\\.|[^"\\])*");$/m);
    const oldCatalog = text.match(/^import \{ startupProviderModels \} from ("(?:\\.|[^"\\])*");$/m);
    if (!oldModule || !oldEndpoint ||
        text !== renderGatewayPlugin(root, JSON.parse(oldEndpoint[1]), JSON.parse(oldModule[1]), oldCatalog && JSON.parse(oldCatalog[1]))) {
      throw new Error("Existing Doitify Gateway plugin has local changes; preserve it and review the configuration.");
    }
  }
  if (!previous || !previous.content.equals(content)) await writeAction({ destination, previous, content });
  return destination;
}
