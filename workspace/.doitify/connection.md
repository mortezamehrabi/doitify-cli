# Connect the existing MCP

1. Use your agent client's native MCP settings. The official configuration is:
   - Name: `doitify`
   - URL: `https://ai-api.doitify.com/mcp`
   - Transport: HTTP (streamable)
   - Auth: OAuth 2.1
   Reuse a working matching connection. Add this server if missing; preserve
   other servers and do not replace global configuration. Only use another
   deployment endpoint if the user explicitly supplies/approves it.
2. First test/reuse an existing authenticated connection. On start/continue or
   reboot recovery, reconnect through the native client if disconnected; do not
   repeat login merely because a new session started. Only when authentication
   is missing/expired, start the client's normal browser-based OAuth login.
   A Doitify sign-in page
   opens for the user to sign in and authorize the intended account. Tell them
   what to do, wait, then resume discovery. Never put passwords or access tokens
   in this folder or ask the user to paste credentials into chat.
3. Let the agent discover the live tools and call `whoami`. Confirm the intended
   account and selected Board membership before reading tasks. For a new
   binding, verify the connection by listing accessible Board names/IDs and
   letting the user select, as described in `DOITIFY.md`. A saved binding means
   verify only that Board, not list the whole account again.

Codex, Claude Code and other clients have different setup commands. Use the
installed client's own MCP help, not guessed flags. This folder does not require
a particular CLI. If client configuration tools are unavailable, present the
settings above and ask the user to add/login to this server, then wait.
An unrelated `browse` server (even if named `servers`) is not Doitify.

If the client does not automatically read `AGENTS.md` / `CLAUDE.md`, explicitly
ask it to read `DOITIFY.md`. A client without MCP support cannot connect
just by reading instructions.

On login, 2FA or missing access, ask the user to complete the step. Do not switch
accounts to bypass permissions. After reconnecting, verify account and Board
access again. These files do not grant permissions or prove a live connection.
