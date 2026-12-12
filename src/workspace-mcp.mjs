import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";

const execute = promisify(execFile);
const endpoint = "https://ai-api.doitify.com/mcp";
const setupPrompt = `Set up the Doitify MCP connection and Board binding for this folder. Read DOITIFY.md, .doitify/connection.md and the current .doitify/project.md. Use OpenCode's existing native Doitify MCP connection. If OpenCode needs authorization, ask me to complete it in /mcps, then resume. Verify the account with whoami and check access to the saved Board, if any. If no Board is bound, list the accessible Boards, let me select one, and save my selection in this folder’s .doitify/project.md as described in DOITIFY.md. Reuse a saved binding; stop if the signed-in account or Board access does not match. Stop after verifying and saving the binding; do not set a mission, schedule monitoring, or act on tasks during this step.`;

export async function startOpenCodeWorkspaceSetup(target) {
  const query = new URLSearchParams({ "location[directory]": target });
  const command = (args) => execute("opencode", args, { cwd: target, timeout: 45000, windowsHide: true });
  let response;
  try {
    response = JSON.parse((await command(["api", "get", `/api/mcp?${query}`])).stdout);
  } catch {
    throw new Error("Could not inspect the OpenCode MCP connection. Use the agent setup below.");
  }
  if (response.location?.directory !== target || !Array.isArray(response.data)) {
    throw new Error("OpenCode did not report the MCP servers for this folder.");
  }
  if (!response.data.some(server => server.name === "doitify")) {
    try {
      await command(["mcp", "add", "doitify", "--url", endpoint]);
    } catch {
      throw new Error("Could not add the Doitify MCP server in OpenCode. Use the agent setup below.");
    }
  }

  await new Promise((resolve, reject) => {
    const child = spawn("opencode", ["--prompt", setupPrompt, target], { cwd: target, stdio: "inherit" });
    child.once("error", () => reject(new Error("Could not start OpenCode for this folder.")));
    child.once("close", (code) => code === 0 ? resolve() : reject(new Error("OpenCode setup was interrupted.")));
  });
}
