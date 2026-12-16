# WITFLAG CLI — development preview

Node.js 22.18 or newer. Windows and Linux are the current CI targets; macOS is deferred.

From the repository root, install dependencies with npm install --ignore-scripts, then run:

```sh
node apps/cli/bin/witflag.mjs --help
node apps/cli/bin/witflag.mjs doctor
npm test --workspace @witflag/cli
```

Set OPENAI_API_KEY, ANTHROPIC_API_KEY or GEMINI_API_KEY in your environment before provider requests. Never commit credentials. Explicit --allow-read, --allow-browser and --allow-mcp flags authorize the corresponding operations. File contents may be sent to the chosen provider. MCP executables run with local user privileges; only use trusted servers. SQLite session and usage databases are not encrypted.

## Release gates

- Actual provider tool calling and streaming against live services.
- Verified file writes, durable checkpoints and conflict handling.
- Approved terminal execution beyond diagnostics.
- Real MCP STDIO and Chromium integration tests.
- Budget enforcement, security review, reproducible dependencies.
- Standalone installation and clean-machine acceptance.

## Install the CI preview

Download the Windows or Linux artifact from a successful WITFLAG CLI workflow on the desired commit. Extract the artifact ZIP, then run:

```sh
npm install --global ./witflag-cli-0.1.0.tgz --ignore-scripts
witflag --version
witflag doctor
```

The archive is bundled with esbuild. Chromium requires a separate Playwright browser installation. See the [Windows quickstart](../../docs/cli/PREMIERE-VERSION.md) for the approved release candidate, its checksum, and installation from npm when available.

Example commands:

```sh
witflag ask "Explain this" --provider openai --model gpt-4.1
witflag ask "Describe image" --provider openai --model gpt-4.1 --image capture.png --allow-image
witflag code "Review and fix" --workspace . --provider openai --model gpt-4.1 --allow-read --allow-write
```

Image files are explicitly sent to the selected provider. Terminal and MCP execution are not sandboxed. See docs/cli/QUOTAS.md for local quota semantics.

This is not a certified V1 release. The CLI currently imports shared TypeScript sources from the monorepo; packing the CLI directory alone is not a supported installation.
