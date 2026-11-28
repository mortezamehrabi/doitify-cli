const name = "doitify-start";
const command = {
  description: "Start or repair Doitify setup in this workspace",
  template: "{file:./.doitify/commands/doitify-start.md}",
};

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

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
