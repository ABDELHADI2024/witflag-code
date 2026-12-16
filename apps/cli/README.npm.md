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

## License

Copyright © 2026 WITFLAG. All rights reserved. The original code is proprietary. See the [license terms](https://github.com/ABDELHADI2024/witflag-code/blob/main/LICENSE) included in the package.
