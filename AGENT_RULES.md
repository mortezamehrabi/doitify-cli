# Doitify CLI development

- Read feature.meta.json first. This package installs instructions and provides
  an explicitly started, bounded local scheduler for verified client commands.
- Keep the raw workspace independent of Node and npm.
- Build from the public workspace sources checked into `workspace/`. A separate
  `doitify-agent-workspace` checkout is optional.
- Bundle only explicit operational paths; no downloaded code, credentials or development history.
- No runtime dependencies, postinstall hooks or telemetry. For interactive
  MCP setup, reuse the agent client's native connection. Dry runs and unattended
  installs stay offline. The scheduler never manages MCP credentials.
- Preserve host files and project settings. Preflight all conflicts before writing.
- Never add --force or silent replacement. Dry-run must not write anything.
- Do not publish to npm without the user's explicit request.
- Run npm test, npm run check and inspect npm pack before releasing.
