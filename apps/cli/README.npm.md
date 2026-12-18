# Witflag Code

Witflag Code is a terminal assistant for software development. Choose an AI model, ask questions about code and switch models from the same interactive session.

## Install

Use Node.js **22.18.0 or later** with npm on Windows or Linux.

```sh
npm install -g @witflag/cli
witflag --version
witflag doctor
witflag
```

## First conversation with NVIDIA

1. Select NVIDIA and an available model in the first-launch picker.
2. Enter your own NVIDIA API key when the masked prompt appears. Keep credentials out of chat messages.
3. Try asking “How can I test a JavaScript function with node:test?”
4. Use `/models` to change models or `/exit` to return to your shell.

If npm installed the CLI but your terminal cannot find it, reopen the terminal and check your npm global bin directory on PATH. On Windows, try `witflag.cmd doctor`.

Run `witflag --help` for command options. File contents you authorize the CLI to read may be sent to your selected provider.

[Windows guide](https://github.com/ABDELHADI2024/witflag-code/blob/main/docs/cli/PREMIERE-VERSION.md) · [Report an issue](https://github.com/ABDELHADI2024/witflag-code/issues)

## MCP Marketplace

Open `/mcp` or `/marketplace`. Filter by name, category or task, then use ↑ and ↓ to choose a service. Tab cycles actions. Enter selects the displayed action. Confirm the destination before connecting. Ctrl+F sends your current search to the public registry. Select **sign in** for OAuth. The default browser opens on this computer. Use the displayed link if needed. Witflag attempts to refresh expiring OAuth tokens in memory when the service supplies a refresh token and a lifetime. An expired session may require sign-in again. Failed tool calls are never replayed automatically. Some services require a separately issued token or client registration. Built-in token references use `WITFLAG_MCP_GITHUB_TOKEN` and the same uppercase pattern for other presets. Login remains in memory only. Select **enable startup** to remember an exact built-in HTTPS destination for future launches. This uses the corresponding environment variable if present. You may need to sign in again. **Disconnect** ends the current connection. **Disable startup** prevents future automatic connections. Registry results and local commands never launch automatically.

Type `favorite` to filter starred services or `recommended` for project suggestions. Use Tab to select **add favorite** or **remove favorite**. Favorites do not grant startup or tool access. With workspace read access, Witflag checks for local markers such as .git and vercel.json without reading their contents.

Select **diagnose** or run `/mcp check github` to refresh the tool list. Witflag retries transient HTTPS discovery failures once. To repair a missing or damaged managed package, select Install. The previous directory is preserved as a backup.

The guided installer supports Playwright, Memory, Sequential Thinking and Context7 Local. Memory stores a graph shared across projects under ~/.witflag/servers/memory.jsonl. Context7 Local sends queries to Context7. Review these data flows before approving.

Choose Playwright in the marketplace to install the pinned @playwright/mcp 0.0.87 with npm under ~/.witflag/servers. Review the installation and connection separately. A compatible browser must be installed. An existing user profile named playwright takes priority.

- `/mcp search docs` searches the public MCP registry and displays up to ten compatible HTTPS entries per query. Search terms go to the registry. Third-party listings are untrusted. Verify the host independently before connecting.
- `/mcp list`, `/mcp tools github`, `/mcp off github` show status, list tools or disconnect.
- Start Witflag with `--workspace . --allow-read --allow-write` to use connected tools in Build or `/code`. Approve each request separately. Results go to the model. A failed request may have changed remote data. Check before retrying.

Optional user profiles in `~/.witflag/mcp.json` can also launch a locally installed MCP server. Use absolute executable paths, never a shell wrapper. Replace the example paths with your installed Node and Playwright MCP paths.

```json
{
  "mcpServers": {
    "playwright": {
      "command": "C:/Program Files/nodejs/node.exe",
      "args": ["C:/tools/node_modules/@playwright/mcp/cli.js", "--isolated"],
      "timeout": 20000
    },
    "docs": { "url": "https://example.org/mcp", "tokenEnv": "DOCS_MCP_TOKEN" }
  }
}
```

Use `envRefs` to map subprocess variables to environment variable names. Never put secrets in URLs or arguments. Local servers run with your OS permissions. Only connect software you trust.

## License

Copyright © 2026 WITFLAG. All rights reserved. The original code is proprietary. See the [license terms](https://github.com/ABDELHADI2024/witflag-code/blob/main/LICENSE) included in the package.
