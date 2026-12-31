<p align="center">
  <img src="https://raw.githubusercontent.com/Tenebria086/dsh-model-proxy-router/main/docs/assets/banner.svg" width="100%" alt="DSH Model Proxy Router" />
</p>

<p align="center">
  <strong>简体中文</strong> · <a href="https://github.com/Tenebria086/dsh-model-proxy-router/blob/main/README.en.md">English</a>
</p>

<p align="center"><strong>给每个模型单独选代理端口。Clash 继续用规则模式，无需开启全局代理或 TUN。</strong></p>

<p align="center">
  <a href="https://github.com/Tenebria086/dsh-model-proxy-router/releases/latest"><img src="https://img.shields.io/github/v/release/Tenebria086/dsh-model-proxy-router?style=flat-square&amp;label=release&amp;color=3675df" alt="最新版本" /></a>
  <img src="https://img.shields.io/badge/DSH-0.4.x-5261ce?style=flat-square" alt="DSH 0.4.x" />
  <img src="https://img.shields.io/badge/proxy-HTTP%20%2F%20mixed-087f78?style=flat-square" alt="HTTP / mixed" />
  <a href="https://github.com/Tenebria086/dsh-model-proxy-router/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-334155?style=flat-square" alt="MIT License" /></a>
</p>

<p align="center">
  <a href="https://github.com/Tenebria086/dsh-model-proxy-router/releases/latest"><strong>下载离线包</strong></a> ·
  <a href="#安装">安装</a> ·
  <a href="#规则示例">规则示例</a> ·
  <a href="#常见问题">常见问题</a> ·
  <a href="https://github.com/Tenebria086/dsh-model-proxy-router/issues">反馈问题</a>
</p>

## 安装

**DSH Model Proxy Router** 是 DeepSeek Harness 的第三方插件。它只为匹配的模型请求指定 HTTP 代理或直连，其余请求沿用 DSH 的网络设置。默认规则把 `openai` 送到 `127.0.0.1:7890`。

| 安装方式 | 在 DSH 的「插件 → 添加插件」中操作 |
| --- | --- |
| **离线 ZIP** | 在 [Releases](https://github.com/Tenebria086/dsh-model-proxy-router/releases/latest) 下载 `dsh-model-proxy-router-v*.zip`，解压到固定目录。在「包名或地址」中填写含 `package.json` 的文件夹绝对路径。 |
| **npm** | 在「包名或地址」中填写 `dsh-model-proxy-router`。若安装源暂时查不到包，切到 npm 官方源重试，或使用离线 ZIP。 |

点 **安装 → 立即启用**，打开 **设置 → 模型代理**。把端口改成代理软件实际监听的 HTTP 或 mixed 端口，点 **测试代理**，再点 **保存**。新请求立即生效，正在生成的回复继续走原路径。

> **从旧版升级**
> 新版采用统一包名 `dsh-model-proxy-router`。从旧包迁移前，请先记下现有规则和顺序，停用旧版后再安装新版。DSH 可能按包名保存覆盖项，安装后请核对规则。不要同时启用两份插件。使用本地目录安装时，DSH 会链接该目录，请勿在安装后移动它。

## 规则示例

假设你想让一个 OpenAI 模型单独使用另一个端口，其余 OpenAI 请求走默认端口，DeepSeek 直连。把精确规则放在前面，**第一条匹配的规则生效**。

| 顺序 | 匹配 | 网络路径 | 适用范围 |
| :---: | --- | --- | --- |
| 1 | `openai/gpt-6-luna` | `127.0.0.1:7897` | 指定模型 |
| 2 | `openai` | `127.0.0.1:7890` | 其余 OpenAI API 模型 |
| 3 | `openai-codex` | `127.0.0.1:7890` | Codex 账号模型 |
| 4 | `openrouter/anthropic/claude-*` | `127.0.0.1:7890` | 模型 ID 中含有斜线的通配规则 |
| 5 | `deepseek-official` | 直连 | 忽略进程级代理设置 |
| — | 未命中 | 沿用 DSH 设置 | 仍可能使用进程代理 |

提供商 ID 不区分大小写，模型 ID 区分大小写。第一个 `/` 分隔二者，后面的斜线属于模型 ID。`*` 匹配任意多个字符，`?` 匹配一个字符。上表是示例，只有 `openai → 127.0.0.1:7890` 是内置规则。

## 在设置页检查路由

1. **选择模型**　点击「加载模型目录」，依次选择提供商和模型。目录中找不到时可以手动输入 ID。
2. **预览规则**　点击「预览路由」查看命中的规则、方式和端口。切换「未保存草稿」和「已生效规则」可以对比修改前后，不会调用模型。
3. **添加例外**　点击「添加精确规则」将其插入第一行。已有相同规则时会定位到原行。调整端口和顺序后保存。
4. **核对请求**　正常发起一次推理，展开「近期路由日志」并刷新。日志保留请求当时的路由选择、执行状态和耗时。

<p align="center">
  <img src="https://raw.githubusercontent.com/Tenebria086/dsh-model-proxy-router/main/docs/assets/settings-zh.png" width="680" alt="中文设置页示例。OpenAI 使用 7890 端口，DeepSeek 直连，预览命中第一条规则。" />
</p>

## 常见问题

<details>
<summary><strong>测试代理成功，为什么模型仍然无法使用？</strong></summary>

测试由运行 DSH Host 的机器发起。点击按钮后，插件请求代理建立到 `api.openai.com:443` 的 HTTP CONNECT 隧道，最多等待 5 秒，收到 HTTP 200 后立即关闭。测试不发送 API 密钥或对话内容，也不验证 TLS 握手、模型权限或其他域名。实际出口由代理软件的规则决定。

- 连接被拒绝时，检查端口是否正在监听。只支持 HTTP 和 mixed 入口，不支持纯 SOCKS、PAC 或需要账号密码的代理。
- HTTP 407 表示代理要求认证。未保存的草稿可以测试本机回环地址，其他主机须先保存为有效代理。
- 主机只填 IP 或主机名，端口填 1–65535 的整数。远程部署时，`127.0.0.1` 指向 Host 所在机器。

</details>

<details>
<summary><strong>为什么 OpenAI、Codex 和模型列表的路径可能不同？</strong></summary>

DSH 将 `openai` 与 `openai-codex` 分开注册。插件处理经过 `llm/stream` 的请求，包括会话、子代理、生成标题和压缩。模型列表发现和独立登录沿用 DSH 默认网络。推理期间触发的 OAuth 刷新可能跟随本次规则。

命中规则的 Codex 请求使用 HTTPS SSE，避免复用旧 WebSocket。Bedrock 使用请求级代理参数。自带网络客户端、独立进程或显式 dispatcher 的其他适配器需单独验证。请避免同时启用会替换全局 undici dispatcher 的插件。

</details>

<details>
<summary><strong>代理失效时会自动直连吗？</strong></summary>

严格保护始终开启。命中的代理不可用、路由无法初始化或检测到分发器被替换时，请求会报错。无效热更新会保留上一份有效规则。启动时若匹配式无法解析，请求执行到该行就会被阻断，直到规则修复。明确配置「直连」和未命中规则是两种不同的行为。

</details>

<details>
<summary><strong>日志和草稿保存在哪里？</strong></summary>

最近 100 条推理记录仅保留在 Host 内存中，可手动清空，重启 Host 或卸载插件后消失。只记录时间、提供商、模型 ID、规则和路由元数据，不保存密钥、会话 ID、对话、回复或原始错误。诊断接口仅对 Host 所有者开放。

未保存的规则暂存在当前浏览器标签页的 `sessionStorage` 中。其他窗口修改配置后，覆盖前需要确认。模型目录最多返回 128 个提供商、8192 个模型，等待 4 秒后展示已有结果。预览最多接受 512 条草稿规则。

</details>

## 开发与验证

兼容范围由 `engines.dsh` 声明为 `^0.4.0-rc.1`。已使用 DSH `0.4.0-rc.2` 的运行时模块验证。插件依赖部分宿主适配器接口，升级 DSH 后建议复测。

使用 Node.js 24、pnpm 和 OpenSSL。在 Windows 上，网络测试会优先使用 Git for Windows 附带的 OpenSSL。

```sh
git clone https://github.com/Tenebria086/dsh-model-proxy-router.git
cd dsh-model-proxy-router
pnpm install --frozen-lockfile
pnpm test
```

纯 JavaScript，无需构建。GitHub 自动生成的源码归档不含依赖，仅用于本地安装时可运行 `pnpm install --prod --frozen-lockfile`。测试使用本机 HTTP、HTTPS 和 WSS 模拟服务，无需真实模型账号。

<details>
<summary><strong>代码结构</strong></summary>

| 模块 | 职责 |
| --- | --- |
| `index.js` · `client.js` | Host 入口、规则热更新和双语设置页 |
| `src/rules.js` · `src/router.js` | 规则编译、请求隔离和连接池管理 |
| `src/pi-transport.js` | Codex 和 Bedrock 的请求级传输适配 |
| `src/diagnostics.js` · `src/probe.js` · `src/history.js` | DSH 通信通道、连接测试和内存日志 |

</details>

## 许可证

项目采用 [MIT 许可证](https://github.com/Tenebria086/dsh-model-proxy-router/blob/main/LICENSE)。离线包内的第三方依赖保留各自的许可证和版权声明。
