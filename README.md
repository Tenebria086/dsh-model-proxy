# dsh-model-proxy — 模型代理端口

按 **提供商 / 模型** 为 DeepSeek Harness（DSH）的模型推理请求指定不同的 HTTP 代理主机与端口。例如让 `openai` 走 `127.0.0.1:44428`，而其他模型保持直连或走各自端口。

## 功能

- 规则表保存在插件行 `model-proxy` 的配置里，可在界面中随时调整端口、主机、匹配表达式和代理/直连方式。
- 规则**从上到下匹配，第一条生效**：
  - `openai`：匹配该提供商的所有模型（提供商不区分大小写）。
  - `openai/gpt-6-luna`：只匹配该模型；模型 id 中的 `/` 原样保留（如 `openrouter/anthropic/claude-*`）。
  - `*`、`?` 可在提供商或模型段中作通配。
  - `direct` 模式强制该匹配走直连，可用来覆盖进程级 `HTTPS_PROXY`。
- 未匹配的请求保持 DSH 原有网络行为（可能仍受进程级 `HTTPS_PROXY` 等环境影响），其他流量（Web UI、MCP、web 搜索、终端子进程等）完全不受本插件影响。
- 保存后对新请求立即生效，无需重启 DSH（`rules` 是 volatile 配置）。
- 内置默认规则：`openai → 127.0.0.1:44428`（可在设置页改成你的代理端口，或点“恢复默认”还原）。
- 草稿保护：未保存的修改会保留在当前浏览器标签页的 `sessionStorage` 中，关闭设置面板或切换页面后重新进入会恢复草稿；关闭/刷新页面时浏览器会提示未保存更改。

## 安装（本地目录 / 压缩包）

本压缩包已自带运行所需的 `node_modules`（`undici 8.12.4`、`@deepseek-ai/schemastery 3.21.0` 及其传递依赖），**不需要单独安装依赖，也不需要联网安装**；不要删除或替换其中的 `node_modules`。

1. 将压缩包里的 `dsh-model-proxy` 文件夹解压到一个固定位置，例如 `D:\dsh-plugins\dsh-model-proxy`。DSH 以 `link:` 链接方式记录本地插件，安装后不要删除或移动该目录。
2. 打开 DSH 侧边栏 **插件 / Plugins** → 右上角 **Add plugin / 添加插件**（或下拉箭头里的 **Install a third-party plugin**）。
3. 在包名字段填入该文件夹的**绝对路径**（例如 `D:\dsh-plugins\dsh-model-proxy`），点 **Install**；安装完成后点 **Enable now**（或稍后在列表里打开开关）。
4. 对方的 DSH 版本需满足 `engines.dsh: ^0.4.0-rc.1`（0.4.0 系列，`0.4.0-rc.1` 及以上、`0.5.0` 以下）。
5. 插件不携带任何 API Key 或本机配置；朋友安装后请到 **设置 → 模型代理** 把默认端口 `44428` 改成自己的代理端口并保存。
6. 如果想在本地跑测试：在该目录执行 `pnpm install`（安装 devDependencies 中的 `react`、`react-dom`），再执行 `node --test test/*.test.mjs`。

## 使用

1. 打开 DSH 设置面板中的 **模型代理** 页面；或者在 **插件** 页找到 **Model proxy ports / 模型代理端口** 这个包，点该条目的配置按钮进入同一页面。
2. 每条规则是一张卡片，字段依次是：**匹配**（提供商或 `提供商/模型`）、**方式**（走代理 / 直连）、**代理主机**（默认 `127.0.0.1`，只填主机名或 IP，不含 `http://` 与端口）、**端口**。
3. 点击 **添加规则** 新增一行；用 `↑` / `↓` 调整优先级，用 **删除** 移除。卡片右上/下方显示规则序号。
4. 修改后点 **保存**；有校验问题时点保存会标红对应字段并提示需要修正的处数（例如匹配式不能含空格、主机不能带协议或端口、端口须为 1–65535 的整数）。**放弃更改** 丢弃草稿并载入最新配置；**恢复默认** 会先弹出内联确认，确认后清除用户覆盖、回到包内默认规则。
5. 规则从上到下、第一条生效。匹配式支持 `*` 与 `?` 通配；提供商段不区分大小写，模型段区分大小写。

## 限制

- 只支持 `http://` 代理（`undici` 的 `ProxyAgent`）；不支持 SOCKS / PAC。Clash 的 mixed 端口（同时提供 HTTP 与 SOCKS5）可直接作为 HTTP 代理使用；纯 SOCKS 端口需要让 Clash 另开 HTTP/mixed 端口。
- 只覆盖经过 `llm/stream` 的模型推理请求，包括会话、子代理、标题、压缩等辅助调用。**模型列表发现（`GET /models`）**、**OAuth 登录/刷新换 token** 不经过该事件，仍走进程默认网络策略。
- 一个进程只有一个 undici 全局 dispatcher：本插件把它换成“按请求上下文分流”的路由器，未带上下文的请求原样委托给安装前的 dispatcher；卸载/禁用插件时恢复原状并关闭自建 agent。若同时使用其他会替换全局 dispatcher 的插件，加载顺序可能互相覆盖（本插件卸载时会还原它安装时的前一个 dispatcher）。
- 代理地址中不支持账号密码（界面只编辑主机与端口）。
- 代理 URL 的健康状况不会预检（设置页保存也不会测试连通性）；端口填错或代理未启动时，匹配的模型请求会直接报连接失败。可先在终端验证：`curl -x http://127.0.0.1:44428 https://api.openai.com/v1/models -H "Authorization: Bearer $OPENAI_API_KEY"`。

## 实现

- `index.js`（Host）：声明 volatile 的 `rules` 配置；监听 `llm/stream` waterfall，按 `options.provider` / `options.model` 选出第一条命中规则，通过 `AsyncLocalStorage` 把选定的 undici agent 绑定到本次调用，并包裹返回的异步迭代器，使惰性执行的请求也在该上下文中发起。
- `src/rules.js`：纯函数——匹配式编译、规则校验、代理 URL 构建与首条命中。
- `src/router.js`：安装路由 dispatcher。`dispatch()` 读取当前异步上下文：有 agent 用对应 `ProxyAgent`（按代理 URL 缓存连接池）或直连 `Agent`，没有则委托给安装前的全局 dispatcher。
- `client.js`（浏览器）：无构建步骤的纯 JS 模块，经 `ctx.configForms.get('model-proxy')` 读写配置、经 `settings.section` 槽位注册设置页；不导入任何 DSH Client 包。改动实时校验、防误触确认、稳定行 key 与丢失草稿恢复均在浏览器端完成。

## 验证

工作区目录内运行单元测试（使用插件自身 `node_modules` 里的 `undici`）：

```sh
node --test test/*.test.mjs
```

测试覆盖（共 16 项）：

- `rules.test.mjs`：通配与优先级、非法规则跳过、代理 URL 校验；
- `router.test.mjs`：两个本地 HTTP 代理下的并发分流、未命中回落、惰性异步生成器路由、直连覆盖与卸载恢复；
- `client-render.test.mjs`：用 React 服务端渲染冒烟验证设置页在就绪/加载/不可用/只读/空规则/直连规则下的输出与槽位注册参数（`react`、`react-dom` 仅为 devDependencies，不随插件运行加载）。
