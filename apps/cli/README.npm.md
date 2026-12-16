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

## Connect MCP servers

Open `/mcp`, type part of a server name, press Enter and check the destination before approving. Choose the login row if the service requires OAuth. Open the displayed link in your browser on the same computer. Some services require a separately issued token or client registration. Built-in token references use `WITFLAG_MCP_GITHUB_TOKEN` and the same uppercase pattern for other presets. Login remains in memory only. Reconnect after restarting.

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
