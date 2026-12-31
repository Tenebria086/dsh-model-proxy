<p align="center">
  <img src="https://raw.githubusercontent.com/Tenebria086/dsh-model-proxy-router/main/docs/assets/banner.svg" width="100%" alt="DSH Model Proxy Router" />
</p>

<p align="center">
  <a href="https://github.com/Tenebria086/dsh-model-proxy-router#readme">简体中文</a> · <strong>English</strong>
</p>

<p align="center"><strong>Choose a proxy per model. Keep Clash in Rule mode with global proxy and TUN off.</strong></p>

<p align="center">
  <a href="https://github.com/Tenebria086/dsh-model-proxy-router/releases/latest"><img src="https://img.shields.io/github/v/release/Tenebria086/dsh-model-proxy-router?style=flat-square&amp;label=release&amp;color=3675df" alt="Latest release" /></a>
  <img src="https://img.shields.io/badge/DSH-0.4.x-5261ce?style=flat-square" alt="DSH 0.4.x" />
  <img src="https://img.shields.io/badge/proxy-HTTP%20%2F%20mixed-087f78?style=flat-square" alt="HTTP / mixed" />
  <a href="https://github.com/Tenebria086/dsh-model-proxy-router/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-334155?style=flat-square" alt="MIT License" /></a>
</p>

<p align="center">
  <a href="https://github.com/Tenebria086/dsh-model-proxy-router/releases/latest"><strong>Download ZIP</strong></a> ·
  <a href="#installation">Installation</a> ·
  <a href="#routing-examples">Routing examples</a> ·
  <a href="#troubleshooting">Troubleshooting</a> ·
  <a href="https://github.com/Tenebria086/dsh-model-proxy-router/issues">Report an issue</a>
</p>

## Installation

**DSH Model Proxy Router** is a third-party plugin for DeepSeek Harness. Assign an HTTP proxy or a direct connection to a provider or a specific model. Unmatched requests keep the existing DSH network settings. The built-in rule sends `openai` to `127.0.0.1:7890`.

| Method | In DSH, open **Plugins → Add plugin** |
| --- | --- |
| **Offline ZIP** | Download `dsh-model-proxy-router-v*.zip` from [Releases](https://github.com/Tenebria086/dsh-model-proxy-router/releases/latest). Extract it to a permanent location and enter the absolute path of the directory containing `package.json`. |
| **npm** | Enter `dsh-model-proxy-router` in the package name or address field. If the package is unavailable on your mirror, try the official npm registry or use the offline ZIP. |

Select **Install → Enable now**, then open **Settings → Model proxy**. Use the HTTP or mixed port your proxy actually listens on. Click **Test proxy**, then **Save**. New requests use the change immediately. Streams already in progress keep their original route.

> **Upgrading from an older version**
> The package is now named `dsh-model-proxy-router`. Record your rules and their order before disabling the older plugin. DSH may associate overrides with a package name, so verify your rules after installation. Enable only one copy. DSH links to local plugin directories, so keep the directory in place.

## Routing examples

Give one OpenAI model its own port, use a different port for the rest, and send DeepSeek requests directly. Put specific rules first. **The first match wins.**

| Order | Match | Route | Applies to |
| :---: | --- | --- | --- |
| 1 | `openai/gpt-6-luna` | `127.0.0.1:7897` | One model |
| 2 | `openai` | `127.0.0.1:7890` | Other OpenAI API models |
| 3 | `openai-codex` | `127.0.0.1:7890` | Models using a Codex account |
| 4 | `openrouter/anthropic/claude-*` | `127.0.0.1:7890` | A wildcard match for IDs containing slashes |
| 5 | `deepseek-official` | Direct | Bypass the process proxy |
| — | No match | DSH defaults | May still use a process proxy |

Provider IDs are case-insensitive. Model IDs are case-sensitive. The first `/` separates the two, and any remaining slashes belong to the model ID. Use `*` for zero or more characters and `?` for one character. Only `openai → 127.0.0.1:7890` is installed by default.

## Check a route in Settings

1. **Choose a model.** Click **Load model catalog**, then select a provider and model. You can also enter IDs manually.
2. **Preview the match.** Click **Preview route** to see the winning rule, mode and port. Compare **Unsaved draft** with **Active rules** without making an inference request.
3. **Add an exception.** **Add exact rule** inserts a rule at the top, or focuses the matching row if it already exists. Adjust the port and priority, then save.
4. **Check a request.** Run a normal inference, then expand and refresh **Recent routing log**. Each entry keeps the original routing decision, status and duration.

<p align="center">
  <img src="https://raw.githubusercontent.com/Tenebria086/dsh-model-proxy-router/main/docs/assets/settings-en.png" width="680" alt="Example settings showing OpenAI on port 7890, a direct DeepSeek rule, and a preview matching rule 1." />
</p>

## Troubleshooting

<details>
<summary><strong>Why can a model fail after the proxy test succeeds?</strong></summary>

The DSH Host asks the selected proxy to open an HTTP CONNECT tunnel to `api.openai.com:443`. The test times out after five seconds and closes the tunnel as soon as it receives HTTP 200. It sends no API key or chat data. TLS negotiation, account permissions and access to other domains remain untested. Your proxy rules determine the final exit.

- For a refused connection, check the listening port. HTTP and mixed ports work. SOCKS-only ports, PAC and authenticated proxies are unsupported.
- HTTP 407 means the proxy requires authentication. Unsaved loopback addresses can be tested directly. Save other hosts as valid proxy rules first.
- Enter a hostname or IP address and a separate integer port from 1 to 65535. On a remote deployment, `127.0.0.1` refers to the Host machine.

</details>

<details>
<summary><strong>Why do OpenAI, Codex and model discovery take different routes?</strong></summary>

DSH registers `openai` and `openai-codex` separately. The plugin handles requests going through `llm/stream`, including conversations, subagents, titles and compaction. Model discovery and standalone sign-in use the default network. OAuth refreshes triggered during inference may follow the model route.

Matched Codex requests use HTTPS SSE to avoid reusing a WebSocket on an old route. Bedrock uses request-specific proxy options. Check third-party adapters that use their own HTTP client, process or explicit dispatcher separately. Avoid running multiple plugins that replace the global undici dispatcher.

</details>

<details>
<summary><strong>Does the plugin retry directly if a proxy fails?</strong></summary>

Strict protection is always on. A failed proxy connection, a route initialization failure or a detected dispatcher replacement produces an error. Invalid live updates leave the previous rules in effect. If an unreadable match is present on startup, requests reaching that row are blocked until you fix it. An explicit **Direct** rule bypasses the process proxy. An unmatched request keeps the DSH defaults.

</details>

<details>
<summary><strong>Where are logs and drafts stored?</strong></summary>

The Host keeps up to 100 inference entries in memory. Clear them manually, restart the Host or unload the plugin to remove them. Entries contain the time, provider, model ID, rule and routing metadata. They exclude credentials, session IDs, prompts, replies and raw errors. Only the Host owner can use diagnostics.

Unsaved rules stay in the current tab's `sessionStorage`. If another window changes the configuration, you must confirm before overwriting it. The catalog returns up to 128 providers and 8192 models, with partial results after four seconds. A preview accepts up to 512 draft rules.

</details>

## Development and testing

The plugin declares `engines.dsh: ^0.4.0-rc.1` and has been tested with runtime modules from DSH `0.4.0-rc.2`. It uses some internal adapter interfaces, so rerun the tests after upgrading DSH.

Use Node.js 24, pnpm and OpenSSL. On Windows, network tests prefer the OpenSSL bundled with Git for Windows.

```sh
git clone https://github.com/Tenebria086/dsh-model-proxy-router.git
cd dsh-model-proxy-router
pnpm install --frozen-lockfile
pnpm test
```

Plain JavaScript, no build step. GitHub's automatic source archives omit dependencies. For a local install without the development tools, run `pnpm install --prod --frozen-lockfile`. Tests use local HTTP, HTTPS and WSS fixtures and require no model account.

<details>
<summary><strong>Code map</strong></summary>

| Module | Responsibility |
| --- | --- |
| `index.js` · `client.js` | Host entry point, live rule updates and bilingual settings |
| `src/rules.js` · `src/router.js` | Rule compilation, request isolation and connection pools |
| `src/pi-transport.js` | Per-request Codex and Bedrock transport options |
| `src/diagnostics.js` · `src/probe.js` · `src/history.js` | DSH communication, proxy tests and in-memory history |

</details>

## License

[MIT License](https://github.com/Tenebria086/dsh-model-proxy-router/blob/main/LICENSE). Third-party dependencies in the offline archive retain their own licenses and copyright notices.
