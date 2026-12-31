/**
 * dsh-model-proxy-router browser half: a settings page that edits the `model-proxy`
 * Host row's volatile `rules` through the shared configForms service.
 *
 * This module intentionally has no build step and imports no Harness Client
 * packages; it only uses React from the browser module table.
 */
window.__ModuleLoader__.load({
  id: 'dsh-model-proxy-router',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'modelProxy'
    const ENTRY_ID = 'model-proxy'
    const RPC_PATH = '/model-proxy'
    const DRAFT_KEY = 'dsh-model-proxy-router:draft:v1'

    const zh = {
      nav: '模型代理',
      title: '模型代理端口',
      intro: '按顺序匹配提供商或模型，首条命中的规则生效。未匹配时沿用 DSH 的网络设置。',
      guide: '匹配语法与网络说明',
      note: '支持 HTTP 代理和 mixed 端口，未命中的请求沿用 DSH 原有网络设置。命中规则的 Codex 请求使用 SSE，避免复用旧连接。规则不适用于模型列表发现和独立登录，推理期间触发的 OAuth 刷新可能遵循规则。严格保护始终开启，命中的规则无法应用时会报告错误，避免请求经默认网络发出。',
      columnMatch: '匹配',
      columnMode: '方式',
      columnHost: '代理主机',
      columnPort: '端口',
      modeProxy: '走代理',
      modeDirect: '直连',
      addRule: '添加规则',
      moveUp: '上移',
      moveDown: '下移',
      remove: '删除',
      save: '保存',
      saving: '正在保存…',
      discard: '放弃更改',
      reset: '恢复默认',
      resetting: '正在恢复…',
      confirmReset: '确认恢复默认',
      cancel: '取消',
      resetConfirmTitle: '恢复默认规则？',
      resetConfirmDetail: '这会清除你的自定义规则并丢弃未保存的草稿，回到包内默认规则（openai → 127.0.0.1:7890）。',
      confirmOverwrite: '确认覆盖',
      overwriteConfirmTitle: '用草稿覆盖当前规则？',
      overwriteConfirmDetail: '确认后将用草稿替换当前规则表。取消可继续检查草稿，放弃更改可载入当前规则。',
      resetDone: '已恢复默认规则。',
      resetFailed: '恢复默认被拒绝：配置校验未通过或被更高优先级配置覆盖。',
      resetError: '恢复默认失败：与应用通信出错。',
      loading: '正在读取配置…',
      unavailable: '当前部署没有提供这条插件的配置表单，无法在这里修改端口。',
      readonly: '当前配置为只读，无法在此修改。',
      empty: '还没有规则。点击下方“添加规则”创建第一条；匹配 openai 即对该提供商的所有模型生效。',
      matchHint: '规则从上到下、第一条生效：填 openai 表示该提供商的所有模型；填 openai/gpt-6-luna 只匹配该模型（模型段区分大小写）；支持 * 和 ? 通配，提供商不区分大小写。',
      hostHint: '代理主机只填主机名或 IP，不含 http:// 与端口，例如 127.0.0.1。保存不会测试代理连通性，请确保该代理端口已启动。',
      effectiveHint: '保存后立即对新请求生效，无需重启 DSH。',
      matchPlaceholder: '例如 openai 或 openai/gpt-6-luna',
      hostPlaceholder: '例如 127.0.0.1',
      portPlaceholder: '例如 7890',
      invalidMatch: '请填写提供商，或 提供商/模型 的匹配式（不能以 / 开头或结尾，不能含空格）',
      invalidHost: '代理主机只填主机名或 IP，不含 http:// 与端口',
      invalidPort: '端口需为 1–65535 的整数',
      fixErrors: '请先修正标出的 {n} 处问题，再保存。',
      saved: '已保存，新请求生效。',
      saveFailed: '保存被拒绝：配置可能已更新、校验未通过，或被更高优先级配置覆盖。草稿已保留。',
      saveError: '保存失败：与应用通信出错。草稿已保留。',
      draftRestored: '已恢复上次未保存的草稿。',
      externalChanged: '规则已在别处更新，或草稿缺少原始配置记录。保存前需要确认覆盖当前规则，放弃更改可载入当前规则。',
      usingDefault: '当前使用包内默认规则',
      customized: '当前为自定义规则',
      previewTitle: '路由预览',
      previewHint: '加载目录后可选择模型，也可以直接填写 ID。预览不会发起推理请求。',
      enterIds: '手动输入',
      chooseIds: '从目录选择',
      chooseProvider: '选择提供商',
      chooseModel: '选择模型',
      previewProvider: '提供商 ID',
      previewModel: '模型 ID',
      previewSource: '规则来源',
      previewEffective: '已生效规则',
      previewDraft: '未保存草稿',
      runPreview: '预览路由',
      previewRunning: '正在预览…',
      previewAdd: '添加精确规则',
      catalogLoad: '加载模型目录',
      catalogLoading: '正在读取模型目录…',
      catalogRefresh: '刷新模型目录',
      catalogEmpty: '目录中没有提供商，仍可手动输入 ID。',
      catalogUnavailable: '该提供商的模型列表暂不可用，可以手动输入模型 ID。',
      catalogTruncated: '目录仅显示部分模型，也可以手动输入 ID。',
      routeDefault: '沿用 DSH 网络设置',
      routeBlocked: '已阻断',
      routeRule: '规则',
      rpcUnavailable: '当前没有 Host 连接，暂时无法使用路由工具。',
      rpcError: '请求未完成，请重试。',
      probeStart: '测试代理',
      probeRunning: '正在测试…',
      probeHint: '由 Host 测试能否通过代理连接 api.openai.com:443，超时 5 秒，无需密钥。',
      probe_connected: '代理已接受到 api.openai.com:443 的隧道请求',
      probe_refused: '连接被拒绝',
      probe_unreachable: '无法连接代理',
      probe_timeout: '连接超时',
      probe_auth: '代理要求认证',
      probe_rejected: '代理拒绝隧道请求',
      probe_protocol: '代理响应格式错误',
      probe_cancelled: '测试已取消',
      probe_not_allowed: '只允许测试本地回环地址及已保存的代理。',
      probe_busy: '已有测试在进行，请重试。',
      milliseconds: '毫秒',
      logsTitle: '近期路由日志',
      logsHint: '仅在内存中记录推理请求的选路和状态，不保存对话内容。最终出口由代理规则决定。',
      logsOpen: '展开日志',
      logsClose: '收起日志',
      logsRefresh: '刷新',
      logsClear: '清空日志',
      logsLoading: '正在读取日志…',
      logsClearing: '正在清空日志…',
      logsEmpty: '暂无路由记录。',
      logsCapacity: '条记录上限',
      logPending: '进行中',
      logSuccess: '成功',
      logError: '失败',
      logAborted: '已中止',
      logBlocked: '已阻断',
    }

    const en = {
      nav: 'Model proxy',
      title: 'Model proxy ports',
      intro: 'The first matching provider or model rule wins. Other requests keep the DSH network settings.',
      guide: 'Matching syntax and network behavior',
      note: 'HTTP proxies and mixed ports are supported. Unmatched requests keep their existing DSH network settings. Matched Codex requests use SSE to avoid reusing an old connection. Model discovery and standalone sign-in use their usual routes. OAuth refreshes during inference may follow the rules. Strict protection is always on. If a matching rule cannot be applied, the request fails without falling back to the default network.',
      columnMatch: 'Match',
      columnMode: 'Mode',
      columnHost: 'Proxy host',
      columnPort: 'Port',
      modeProxy: 'Proxy',
      modeDirect: 'Direct',
      addRule: 'Add rule',
      moveUp: 'Move up',
      moveDown: 'Move down',
      remove: 'Remove',
      save: 'Save',
      saving: 'Saving…',
      discard: 'Discard',
      reset: 'Restore default',
      resetting: 'Restoring…',
      confirmReset: 'Restore default',
      cancel: 'Cancel',
      resetConfirmTitle: 'Restore default rules?',
      resetConfirmDetail: 'This clears your custom rules and discards the unsaved draft, returning to the package default (openai → 127.0.0.1:7890).',
      confirmOverwrite: 'Confirm overwrite',
      overwriteConfirmTitle: 'Replace the current rules with your draft?',
      overwriteConfirmDetail: 'Confirm to replace the current rule list with your draft. Cancel to review the draft, or discard it to load the current rules.',
      resetDone: 'Default rules restored.',
      resetFailed: 'Restore refused: validation failed or a higher-priority configuration overrides this row.',
      resetError: 'Restore failed: could not reach the application.',
      loading: 'Loading configuration…',
      unavailable: 'This deployment does not provide the configuration form for this plugin, so ports cannot be changed here.',
      readonly: 'This configuration is read-only and cannot be changed here.',
      empty: 'No rules yet. Click "Add rule" below to create the first one; matching openai applies to every model of that provider.',
      matchHint: 'Rules apply top to bottom, first match wins: openai matches every model of that provider; openai/gpt-6-luna matches only that model (model names are case-sensitive); * and ? are wildcards; provider names ignore case.',
      hostHint: 'Enter only the proxy host name or IP, without http:// or the port, for example 127.0.0.1. Saving does not test proxy connectivity; make sure that proxy port is running.',
      effectiveHint: 'Saved rules apply to new requests immediately without restarting DSH.',
      matchPlaceholder: 'e.g. openai or openai/gpt-6-luna',
      hostPlaceholder: 'e.g. 127.0.0.1',
      portPlaceholder: 'e.g. 7890',
      invalidMatch: 'Enter a provider or a provider/model match (no leading or trailing slash, no spaces)',
      invalidHost: 'Proxy host must be a host name or IP only, without http:// or a port',
      invalidPort: 'Port must be an integer from 1 to 65535',
      fixErrors: 'Fix the {n} highlighted problem(s) before saving.',
      saved: 'Saved. New requests use the updated rules.',
      saveFailed: 'Save refused: the configuration may have changed, failed validation, or been overridden by a higher-priority configuration. Your draft is kept.',
      saveError: 'Save failed: could not reach the application. Your draft is kept.',
      draftRestored: 'Restored the unsaved draft from earlier.',
      externalChanged: 'The rules changed elsewhere, or the draft has no record of its original rules. Saving requires confirmation before replacing the current rules. Discard to load the current rules.',
      usingDefault: 'Using package defaults',
      customized: 'Using custom rules',
      previewTitle: 'Route preview',
      previewHint: 'Load the catalog to choose a model, or enter IDs directly. Previewing sends no inference request.',
      enterIds: 'Enter IDs',
      chooseIds: 'Choose from catalog',
      chooseProvider: 'Select provider',
      chooseModel: 'Select model',
      previewProvider: 'Provider ID',
      previewModel: 'Model ID',
      previewSource: 'Rules to preview',
      previewEffective: 'Active rules',
      previewDraft: 'Unsaved draft',
      runPreview: 'Preview route',
      previewRunning: 'Previewing…',
      previewAdd: 'Add exact rule',
      catalogLoad: 'Load model catalog',
      catalogLoading: 'Loading the model catalog…',
      catalogRefresh: 'Refresh model catalog',
      catalogEmpty: 'The catalog has no providers. You can enter an ID manually.',
      catalogUnavailable: 'Model suggestions are unavailable for this provider. You can enter an ID manually.',
      catalogTruncated: 'The catalog shows a partial list. You can also enter an ID manually.',
      routeDefault: 'Use existing DSH network settings',
      routeBlocked: 'Blocked',
      routeRule: 'Rule',
      rpcUnavailable: 'Connect to the Host to use the routing tools.',
      rpcError: 'The request could not be completed. Try again.',
      probeStart: 'Test proxy',
      probeRunning: 'Testing…',
      probeHint: 'The Host tests a connection through the proxy to api.openai.com:443. It times out after 5 seconds and uses no API key.',
      probe_connected: 'Proxy accepted CONNECT to api.openai.com:443',
      probe_refused: 'Connection refused',
      probe_unreachable: 'Proxy unreachable',
      probe_timeout: 'Connection timed out',
      probe_auth: 'Proxy authentication required',
      probe_rejected: 'Proxy rejected the tunnel',
      probe_protocol: 'Unexpected proxy response',
      probe_cancelled: 'Test cancelled',
      probe_not_allowed: 'Only loopback addresses and saved proxies can be tested.',
      probe_busy: 'A test is already running. Try again.',
      milliseconds: 'ms',
      logsTitle: 'Recent routing log',
      logsHint: 'Routes and request status stay in memory. Chat content is excluded. The proxy determines the final exit.',
      logsOpen: 'Show log',
      logsClose: 'Hide log',
      logsRefresh: 'Refresh',
      logsClear: 'Clear log',
      logsLoading: 'Loading the log…',
      logsClearing: 'Clearing the log…',
      logsEmpty: 'No routing entries yet.',
      logsCapacity: 'entry limit',
      logPending: 'In progress',
      logSuccess: 'Succeeded',
      logError: 'Failed',
      logAborted: 'Aborted',
      logBlocked: 'Blocked',
    }

    const CSS = `
.dmp-root { display: flex; flex-direction: column; gap: 14px; font-size: 14px; line-height: 22px; color: var(--dsw-alias-label-primary); }
.dmp-header { display: flex; flex-direction: column; gap: 6px; }
.dmp-title { margin: 0; font-size: 16px; line-height: 24px; font-weight: 600; }
.dmp-intro { margin: 0; color: var(--dsw-alias-label-primary); }
.dmp-note { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.dmp-hints { display: flex; flex-direction: column; gap: 4px; }
.dmp-guide summary { cursor: pointer; font-size: 13px; color: var(--dsw-alias-label-secondary); }
.dmp-guide[open] summary { margin-bottom: 6px; }
.dmp-hint { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.dmp-warning { margin: 0; font-size: 13px; line-height: 20px; color: var(--dsw-alias-state-warn-primary); }
.dmp-card { border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); overflow: hidden; }
.dmp-rules { display: flex; flex-direction: column; }
.dmp-rule { display: flex; flex-direction: column; gap: 10px; padding: 14px 16px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dmp-rule:last-child { border-bottom: none; }
.dmp-rule-row { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 10px 12px; }
.dmp-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.dmp-field-match { flex: 1 1 200px; }
.dmp-field-mode { flex: 0 1 112px; }
.dmp-field-host { flex: 1 1 124px; }
.dmp-field-port { flex: 0 1 100px; }
.dmp-field-label { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.dmp-input, .dmp-select { box-sizing: border-box; width: 100%; min-width: 0; height: 36px; padding: 0 10px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm, 6px); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font: inherit; font-size: 14px; line-height: 22px; }
.dmp-input:focus-visible, .dmp-select:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary)); }
.dmp-input:read-only { opacity: .7; }
.dmp-input:disabled, .dmp-select:disabled { opacity: .5; cursor: not-allowed; }
.dmp-input.dmp-invalid { border-color: var(--dsw-alias-state-error-primary); }
.dmp-error { font-size: 12px; line-height: 18px; color: var(--dsw-alias-state-error-primary); }
.dmp-rule-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.dmp-rule-index { margin-right: auto; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.dmp-btn { box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; gap: 4px; height: 36px; padding: 0 14px; border: 0.5px solid var(--dsw-alias-border-l3); border-radius: var(--dsw-radius-md, 8px); background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 14px; line-height: 22px; cursor: pointer; white-space: nowrap; }
@media (hover: hover) {
  .dmp-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
}
.dmp-btn:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary)); }
.dmp-btn:disabled { opacity: .4; cursor: default; }
.dmp-btn.dmp-primary { border: none; background: var(--dsw-alias-button-primary-fill); color: var(--dsw-alias-label-primary-foreground); }
@media (hover: hover) {
  .dmp-btn.dmp-primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }
}
.dmp-btn.dmp-danger { border: none; color: var(--dsw-alias-state-error-primary); }
@media (hover: hover) {
  .dmp-btn.dmp-danger:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover-danger); }
}
.dmp-btn.dmp-compact { height: 28px; padding: 0 10px; border-radius: var(--dsw-radius-sm, 6px); font-size: 12px; line-height: 18px; }
.dmp-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.dmp-spacer { flex: 1 1 auto; }
.dmp-tag { padding: 2px 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.dmp-status { margin: 0; font-size: 13px; line-height: 20px; }
.dmp-status-ok { color: var(--dsw-alias-state-success-primary); }
.dmp-status-error { color: var(--dsw-alias-state-error-primary); }
.dmp-status-info { color: var(--dsw-alias-label-secondary); }
.dmp-empty { padding: 20px 16px; text-align: center; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); }
.dmp-confirm { display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; border: 1px solid var(--dsw-alias-state-error-primary); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); }
.dmp-confirm-title { margin: 0; font-size: 14px; font-weight: 600; }
.dmp-confirm-detail { margin: 0; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); }
.dmp-confirm-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.dmp-panel { display: flex; flex-direction: column; gap: 10px; padding: 14px 16px; }
.dmp-panel-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; }
.dmp-panel-title { margin: 0; font-size: 14px; line-height: 20px; font-weight: 600; }
.dmp-preview-field { flex: 1 1 150px; }
.dmp-preview-source { flex: 0 1 148px; }
.dmp-preview-field select { text-overflow: ellipsis; }
.dmp-route { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; min-width: 0; overflow-wrap: anywhere; }
.dmp-route code { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dmp-preview-result { display: grid; gap: 4px; padding: 9px 12px; border-radius: 8px; background: var(--dsw-alias-bg-base); }
.dmp-route > :first-child { font-weight: 600; }
.dmp-log-meta [data-status="success"] { color: var(--dsw-alias-state-success-primary); }
.dmp-log-meta [data-status="error"], .dmp-log-meta [data-status="blocked"] { color: var(--dsw-alias-state-error-primary); }
.dmp-log-meta [data-status="pending"] { color: var(--dsw-alias-brand-primary); }
.dmp-probe-result { flex-basis: 100%; overflow-wrap: anywhere; }
.dmp-log-content { display: flex; flex-direction: column; gap: 8px; }
.dmp-log-list { padding: 0; margin: 0; list-style: none; max-height: 340px; overflow-y: auto; }
.dmp-log-entry { display: flex; flex-direction: column; gap: 2px; padding: 8px 0; border-top: 1px solid var(--dsw-alias-border-l1); overflow-wrap: anywhere; }
.dmp-log-meta { display: flex; flex-wrap: wrap; gap: 4px 10px; font-variant-numeric: tabular-nums; }
.dmp-log-model { font-size: 13px; font-weight: 600; }
.dmp-log-clear { color: var(--dsw-alias-state-error-primary); }
`

    let nextRowKey = 0
    function makeRowKey() {
      nextRowKey += 1
      return 'r' + nextRowKey
    }

    /** Resolved rules or draft rows -> comparable plain rows (no keys, no defaults). */
    function canonicalRules(rules) {
      if (!Array.isArray(rules)) return []
      return rules.map(rule => {
        const mode = rule?.mode === 'direct' ? 'direct' : 'proxy'
        return {
          match: typeof rule?.match === 'string' ? rule.match : '',
          mode,
          host: typeof rule?.host === 'string' ? rule.host : '127.0.0.1',
          port: mode === 'direct' ? '' : (rule?.port === undefined || rule?.port === null ? '' : String(rule.port)),
        }
      })
    }

    function toDraft(rules) {
      return canonicalRules(rules).map(row => ({ key: makeRowKey(), ...row }))
    }

    function loadStoredDraft() {
      try {
        const raw = window.sessionStorage.getItem(DRAFT_KEY)
        if (raw === null) return null
        const parsed = JSON.parse(raw)
        // Earlier versions stored only the rows, including an intentional empty draft.
        const rows = Array.isArray(parsed) ? parsed : parsed?.rows
        if (!Array.isArray(rows)) return null
        const baselineKey = typeof parsed?.baselineKey === 'string' ? parsed.baselineKey : null
        return { rows: toDraft(rows), baselineKey }
      } catch {
        return null
      }
    }

    function validateRow(row, t) {
      const errors = {}
      const match = String(row.match).trim()
      if (match === '' || match.startsWith('/') || match.endsWith('/') || /\s/.test(match)) {
        errors.match = t('invalidMatch')
      }
      if (row.mode !== 'direct') {
        const host = String(row.host).trim()
        const portText = String(row.port).trim()
        let hostOk = host !== '' && !/[\s/@?#\\]/.test(host)
        if (hostOk) {
          const bracketed = host.includes(':') && !host.startsWith('[') ? '[' + host + ']' : host
          try {
            const url = new URL('http://' + bracketed + ':1')
            hostOk = url.hostname !== ''
          } catch {
            hostOk = false
          }
        }
        if (!hostOk) errors.host = t('invalidHost')
        else if (!/^\d+$/.test(portText) || Number(portText) < 1 || Number(portText) > 65535) errors.port = t('invalidPort')
      }
      return errors
    }

    function firstErrorLocation(rows, errors) {
      for (let row = 0; row < rows.length; row += 1) {
        for (const field of ['match', 'host', 'port']) {
          if (errors[row][field] !== undefined) return { row, field }
        }
      }
      return undefined
    }

    function fieldError(row, field, rowErrors, showErrors) {
      if (!showErrors || rowErrors[field] === undefined) return null
      return h('div', {
        id: 'dmp-' + row.key + '-' + field + '-err',
        className: 'dmp-error',
        role: 'alert',
      }, rowErrors[field])
    }

    function errorDescribedBy(row, field, rowErrors, showErrors) {
      return showErrors && rowErrors[field] !== undefined ? 'dmp-' + row.key + '-' + field + '-err' : undefined
    }

    function Header(props) {
      return h('div', { className: 'dmp-header' },
        h('h2', { className: 'dmp-title' }, props.t('title')),
        h('p', { className: 'dmp-intro' }, props.t('intro')),
        h('p', { className: 'dmp-note' }, props.t('effectiveHint')),
      )
    }

    function normalizedDraft(rows) {
      return rows.map(row => row.mode === 'direct'
        ? { match: row.match.trim(), mode: 'direct' }
        : { match: row.match.trim(), mode: 'proxy', host: row.host.trim(), port: row.port.trim() })
    }

    function useRpcTask(connection, scope = '') {
      const available = typeof connection?.rpc?.call === 'function'
      const [state, setState] = React.useState(null)
      const active = React.useRef(null)

      React.useEffect(() => {
        setState(current => current?.connection === connection && current?.scope === scope ? current : null)
        return () => {
          active.current?.abort()
          active.current = null
        }
      }, [connection, scope])

      const run = React.useCallback(async (method, payload) => {
        if (!available) return
        active.current?.abort()
        const controller = new AbortController()
        active.current = controller
        const request = { connection, scope, method }
        const finish = (status, value) => {
          if (active.current !== controller) return
          active.current = null
          setState(current => ({ ...request, status, value: status === 'success' ? value : current?.value }))
        }
        setState(current => ({ ...request, status: 'pending', value: current?.scope === scope && current?.connection === connection ? current?.value : undefined }))
        try {
          const response = await connection.rpc.call(RPC_PATH, method, payload, controller.signal)
          if (response.ok) finish('success', response.value)
          else finish('error')
        } catch {
          finish('error')
        }
      }, [available, connection, scope])

      const result = state?.connection === connection && state?.scope === scope ? state : null
      return { available, result, run }
    }

    function useDiagnosticConnection(connection) {
      const state = connection?.state
      const subscribe = React.useCallback(listener => state?.subscribe(listener) ?? (() => {}), [state])
      const snapshot = React.useCallback(() => state?.getSnapshot(), [state])
      const status = React.useSyncExternalStore(subscribe, snapshot, snapshot)
      return state === undefined || status === 'connected' ? connection : undefined
    }

    const routeLabels = { proxy: 'modeProxy', direct: 'modeDirect', default: 'routeDefault', blocked: 'routeBlocked' }
    const logStatuses = { pending: 'logPending', success: 'logSuccess', error: 'logError', aborted: 'logAborted', blocked: 'logBlocked' }

    function proxyEndpoint(proxyUrl) {
      if (!proxyUrl) return null
      try {
        const url = new URL(proxyUrl)
        return url.hostname + ':' + (url.port || '80')
      } catch {
        return null
      }
    }

    function RouteSummary({ t, route }) {
      const endpoint = proxyEndpoint(route.proxyUrl)
      return h('div', { className: 'dmp-route' },
        h('span', null, t(routeLabels[route.mode])),
        Number.isInteger(route.index) ? h('span', null, t('routeRule'), ' #', route.index + 1) : null,
        route.match ? h('code', null, route.match) : null,
        endpoint ? h('code', null, endpoint) : null,
      )
    }

    function OptionInput({ id, field, label, value, choices, placeholder, manual, onChange }) {
      const props = { id, value, onChange, 'data-field': field }
      const fromList = !manual && choices.length > 0
      return h('div', { className: 'dmp-field dmp-preview-field' },
        h('label', { className: 'dmp-field-label', htmlFor: id }, label),
        fromList ? h('select', { ...props, className: 'dmp-select', title: value || placeholder },
          h('option', { value: '' }, placeholder),
          value && !choices.some(item => item.id === value) ? h('option', { value }, value) : null,
          choices.map(item => h('option', { key: item.id, value: item.id },
            item.name && item.name !== item.id ? item.id + ' · ' + item.name : item.id)),
        ) : h('input', { ...props, className: 'dmp-input', type: 'text', autoComplete: 'off', spellCheck: false }),
      )
    }

    function RoutePreview({ t, connection, draftRules, revision, writable, onAddExact }) {
      const id = React.useId()
      const [provider, setProvider] = React.useState('')
      const [model, setModel] = React.useState('')
      const [manual, setManual] = React.useState(false)
      const [preferredSource, setPreferredSource] = React.useState(null)
      const catalog = useRpcTask(connection)
      const providers = catalog.result?.value?.providers ?? []
      const exactProvider = providers.find(item => item.id === provider)
      const providerId = exactProvider?.id ?? provider.trim()
      const selectedProvider = exactProvider ?? providers.find(item => item.id.toLowerCase() === providerId.toLowerCase())
      const models = selectedProvider?.models ?? []
      const modelId = models.some(item => item.id === model) ? model : model.trim()
      const source = draftRules === null ? 'effective' : (preferredSource ?? 'draft')
      const scope = JSON.stringify([providerId, modelId, source, source === 'draft' ? draftRules : revision])
      const preview = useRpcTask(connection, scope)
      const catalogPending = catalog.result?.status === 'pending'
      const previewPending = preview.result?.status === 'pending'
      const haveIds = providerId.length > 0 && modelId.length > 0
      const canAdd = haveIds && !/[\s/*?]/.test(providerId) && !/[\s*?]/.test(modelId) && !modelId.endsWith('/')

      function runPreview() {
        const payload = { provider: providerId, model: modelId }
        if (source === 'draft') payload.rules = draftRules
        return preview.run('preview', payload)
      }

      return h('section', { className: 'dmp-card dmp-panel', 'aria-labelledby': id + '-title' },
        h('div', { className: 'dmp-panel-head' },
          h('h3', { className: 'dmp-panel-title', id: id + '-title' }, t('previewTitle')),
          h('div', { className: 'dmp-toolbar' },
            providers.length ? h('button', { type: 'button', className: 'dmp-btn dmp-compact',
              onClick: () => setManual(!manual) }, t(manual ? 'chooseIds' : 'enterIds')) : null,
            h('button', { type: 'button', className: 'dmp-btn dmp-compact', disabled: !catalog.available || catalogPending,
              onClick: () => catalog.run('catalog', {}) }, t(catalog.result?.value ? 'catalogRefresh' : 'catalogLoad')),
          ),
        ),
        h('p', { className: 'dmp-hint' }, t('previewHint')),
        !preview.available ? h('p', { className: 'dmp-warning', role: 'status' }, t('rpcUnavailable')) : null,
        h('div', { className: 'dmp-rule-row' },
          h(OptionInput, { id: id + '-provider', field: 'preview-provider', label: t('previewProvider'), value: provider, choices: providers,
            manual, placeholder: t('chooseProvider'),
            onChange: event => {
              const value = event.target.value
              const nextId = providers.find(item => item.id === value)?.id ?? value.trim()
              if (nextId.toLowerCase() !== providerId.toLowerCase()) setModel('')
              setProvider(value)
            } }),
          h(OptionInput, { id: id + '-model', field: 'preview-model', label: t('previewModel'), value: model,
            manual, placeholder: t('chooseModel'), choices: models, onChange: event => setModel(event.target.value) }),
          h('div', { className: 'dmp-field dmp-preview-source' },
            h('label', { className: 'dmp-field-label', htmlFor: id + '-source' }, t('previewSource')),
            h('select', { className: 'dmp-select', id: id + '-source', value: source, 'data-field': 'preview-source',
              onChange: event => setPreferredSource(event.target.value) },
            h('option', { value: 'effective' }, t('previewEffective')),
            draftRules !== null ? h('option', { value: 'draft' }, t('previewDraft')) : null),
          ),
        ),
        catalogPending ? h('p', { className: 'dmp-hint', role: 'status' }, t('catalogLoading')) : null,
        catalog.result?.status === 'error' ? h('p', { className: 'dmp-warning', role: 'status' }, t('rpcError')) : null,
        catalog.result?.status === 'success' && providers.length === 0 ? h('p', { className: 'dmp-hint', role: 'status' }, t('catalogEmpty')) : null,
        catalog.result?.value?.truncated ? h('p', { className: 'dmp-hint' }, t('catalogTruncated')) : null,
        selectedProvider?.unavailable ? h('p', { className: 'dmp-hint', role: 'status' }, t('catalogUnavailable')) : null,
        h('div', { className: 'dmp-toolbar' },
          h('button', { type: 'button', className: 'dmp-btn dmp-compact dmp-primary', disabled: !preview.available || !haveIds || previewPending,
            onClick: runPreview }, t('runPreview')),
          h('button', { type: 'button', className: 'dmp-btn dmp-compact', disabled: !writable || !canAdd,
            onClick: () => onAddExact(providerId, modelId) }, t('previewAdd')),
        ),
        previewPending ? h('p', { className: 'dmp-hint', role: 'status' }, t('previewRunning')) : null,
        preview.result?.status === 'error' ? h('p', { className: 'dmp-warning', role: 'status' }, t('rpcError')) : null,
        preview.result?.status === 'success' ? h('div', { className: 'dmp-preview-result', role: 'status' },
          h('span', { className: 'dmp-hint' }, t(source === 'draft' ? 'previewDraft' : 'previewEffective')),
          h(RouteSummary, { t, route: preview.result.value }),
        ) : null,
      )
    }

    function ProxyProbe({ t, connection, host, port, disabled }) {
      const probe = useRpcTask(connection, JSON.stringify([host, port]))
      const pending = probe.result?.status === 'pending'
      const value = probe.result?.status === 'success' ? probe.result.value : null
      const success = value?.ok === true
      return h(React.Fragment, null,
        h('button', { type: 'button', className: 'dmp-btn dmp-compact', title: t('probeHint'), disabled: !probe.available || disabled || pending,
          onClick: () => probe.run('probe', { host, port }) }, t('probeStart')),
        pending ? h('p', { className: 'dmp-probe-result dmp-hint', role: 'status' }, t('probeRunning')) : null,
        probe.result?.status === 'error' ? h('p', { className: 'dmp-probe-result dmp-status dmp-status-error', role: 'status' }, t('rpcError')) : null,
        value ? h('p', { className: 'dmp-probe-result dmp-status ' + (success ? 'dmp-status-ok' : 'dmp-status-error'), role: 'status' },
          t('probe_' + value.code),
          Number.isFinite(value.latencyMs) ? ' · ' + Math.round(value.latencyMs) + ' ' + t('milliseconds') : null,
          value.status ? ' · HTTP ' + value.status : null,
        ) : null,
      )
    }

    function LogEntry({ t, entry }) {
      const time = new Date(entry.time)
      return h('li', { className: 'dmp-log-entry' },
        h('div', { className: 'dmp-log-model' }, entry.provider, ' / ', entry.model),
        h(RouteSummary, { t, route: entry }),
        h('div', { className: 'dmp-log-meta dmp-hint' },
          h('time', { dateTime: time.toISOString(), title: time.toLocaleString() }, time.toLocaleTimeString()),
          h('span', { 'data-status': entry.status }, t(logStatuses[entry.status])),
          Number.isFinite(entry.durationMs) ? h('span', null, Math.round(entry.durationMs), ' ', t('milliseconds')) : null,
        ),
      )
    }

    function RouteLogContents({ t, connection, id }) {
      const { available, result, run } = useRpcTask(connection)
      React.useEffect(() => { void run('logs', {}) }, [run])
      const pending = result?.status === 'pending'
      const entries = result?.value?.entries ?? []
      if (!available) return h('p', { className: 'dmp-warning', role: 'status', id }, t('rpcUnavailable'))
      return h('div', { className: 'dmp-log-content', id },
        h('div', { className: 'dmp-toolbar' },
          h('button', { type: 'button', className: 'dmp-btn dmp-compact', disabled: pending, onClick: () => run('logs', {}) }, t('logsRefresh')),
          h('button', { type: 'button', className: 'dmp-btn dmp-compact dmp-log-clear', disabled: pending || (result?.status === 'success' && entries.length === 0),
            onClick: () => run('clear', {}) }, t('logsClear')),
          result?.value ? h('small', { className: 'dmp-hint' }, result.value.capacity, ' ', t('logsCapacity')) : null,
        ),
        pending ? h('p', { className: 'dmp-hint', role: 'status' }, t(result.method === 'clear' ? 'logsClearing' : 'logsLoading')) : null,
        result?.status === 'error' ? h('p', { className: 'dmp-warning', role: 'status' }, t('rpcError')) : null,
        result?.status === 'success' && entries.length === 0 ? h('p', { className: 'dmp-hint', role: 'status' }, t('logsEmpty')) : null,
        entries.length > 0 ? h('ul', { className: 'dmp-log-list', 'aria-label': t('logsTitle'), tabIndex: 0 }, entries.map(entry =>
          h(LogEntry, { key: entry.id, t, entry }),
        )) : null,
      )
    }

    function RouteLogPanel({ t, connection }) {
      const id = React.useId()
      const [open, setOpen] = React.useState(false)
      return h('section', { className: 'dmp-card dmp-panel', 'aria-labelledby': id + '-title' },
        h('div', { className: 'dmp-panel-head' },
          h('h3', { className: 'dmp-panel-title', id: id + '-title' }, t('logsTitle')),
          h('button', { type: 'button', className: 'dmp-btn dmp-compact', 'aria-expanded': open, 'aria-controls': id,
            onClick: () => setOpen(current => !current) }, t(open ? 'logsClose' : 'logsOpen')),
        ),
        h('p', { className: 'dmp-hint' }, t('logsHint')),
        open ? h(RouteLogContents, { id, t, connection }) : h('div', { id, hidden: true }),
      )
    }

    function ModelProxySection(props) {
      const t = props.t
      const form = props.form
      const connection = useDiagnosticConnection(props.connection)
      const subscribe = React.useCallback(listener => form.subscribe(listener), [form])
      const readSnapshot = React.useCallback(() => form.getSnapshot(), [form])
      const snap = React.useSyncExternalStore(subscribe, readSnapshot, readSnapshot)

      const baseline = canonicalRules(snap.value?.rules)
      const baselineKey = JSON.stringify(baseline)
      const liveRows = React.useMemo(() => toDraft(baseline), [baselineKey])
      const [workingDraft, setWorkingDraft] = React.useState(loadStoredDraft)
      const [message, setMessage] = React.useState(() => (
        workingDraft === null ? null : { kind: 'info', text: t('draftRestored') }
      ))
      const [pendingAction, setPendingAction] = React.useState(null)
      const [showErrors, setShowErrors] = React.useState(false)
      const [confirmation, setConfirmation] = React.useState(null)

      const pendingFocusRef = React.useRef(null)
      const listRef = React.useRef(null)
      const addButtonRef = React.useRef(null)
      const resetButtonRef = React.useRef(null)
      const saveButtonRef = React.useRef(null)
      const confirmCancelRef = React.useRef(null)

      const busy = pendingAction !== null
      const ready = snap.status === 'ready'
      const writable = ready && snap.writable === true
      const draft = workingDraft?.rows ?? liveRows
      const dirty = workingDraft !== null && (!ready || JSON.stringify(canonicalRules(draft)) !== baselineKey)
      const draftRules = dirty ? normalizedDraft(draft) : null
      const externalChanged = ready && dirty && workingDraft.baselineKey !== baselineKey
      const errors = draft.map(row => validateRow(row, t))
      const errorCount = errors.reduce((count, entry) => count + Object.keys(entry).length, 0)
      const hasErrors = errorCount > 0
      const hasOverride = snap.user !== undefined && snap.user !== null
        && typeof snap.user === 'object' && !Array.isArray(snap.user)
        && Object.prototype.hasOwnProperty.call(snap.user, 'rules')
      const activeConfirmation = writable && confirmation !== null && confirmation.revision === snap.revision
        && confirmation.baselineKey === baselineKey ? confirmation.action : null
      const confirmReset = activeConfirmation === 'reset' && hasOverride
      const confirmOverwrite = activeConfirmation === 'overwrite' && externalChanged

      // Wait for a real baseline before clearing a saved draft. Once a draft
      // agrees with the Host, future Host updates should follow the live value.
      React.useEffect(() => {
        if (!ready) return
        if (!dirty && workingDraft !== null) {
          setWorkingDraft(null)
          setMessage(current => current?.kind === 'info' ? null : current)
        }
        try {
          if (dirty) {
            window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify({
              rows: canonicalRules(workingDraft.rows),
              baselineKey: workingDraft.baselineKey,
            }))
          } else window.sessionStorage.removeItem(DRAFT_KEY)
        } catch {
          // Storage may be unavailable; the draft still lives in this view.
        }
      }, [ready, dirty, workingDraft])

      React.useEffect(() => {
        if (!dirty) return undefined
        const onBeforeUnload = event => {
          event.preventDefault()
          event.returnValue = ''
        }
        window.addEventListener('beforeunload', onBeforeUnload)
        return () => window.removeEventListener('beforeunload', onBeforeUnload)
      }, [dirty])

      // Move keyboard focus after structural row changes (add, remove, move).
      function focusPending() {
        const pending = pendingFocusRef.current
        if (pending === null) return
        pendingFocusRef.current = null
        if (pending === 'add') {
          if (addButtonRef.current !== null) addButtonRef.current.focus()
          return
        }
        const root = listRef.current
        if (root === null) return
        const selector = pending.field !== undefined
          ? '[data-row-key="' + pending.key + '"] [data-field="' + pending.field + '"]'
          : '[data-row-key="' + pending.key + '"] [data-action="' + pending.action + '"]'
        const target = root.querySelector(selector)
        if (target instanceof HTMLElement) {
          target.focus()
          if (typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'nearest' })
        }
      }

      React.useEffect(focusPending, [draft, showErrors])

      React.useEffect(() => {
        if (confirmReset || confirmOverwrite) confirmCancelRef.current?.focus()
      }, [confirmReset, confirmOverwrite])

      function updateDraft(rows) {
        const original = workingDraft === null ? baselineKey : workingDraft.baselineKey
        setWorkingDraft({ rows, baselineKey: original })
        setMessage(null)
        setConfirmation(null)
      }

      function editRow(index, patch) {
        if (busy || !writable) return
        updateDraft(draft.map((row, i) => (i === index ? { ...row, ...patch } : row)))
      }

      function moveRow(index, offset) {
        if (busy || !writable) return
        const target = index + offset
        if (target < 0 || target >= draft.length) return
        const next = draft.slice()
        const moved = next[index]
        next[index] = next[target]
        next[target] = moved
        // When the moved row reaches an edge, that direction button becomes
        // disabled; focus the opposite direction button of the same row.
        const action = offset === -1
          ? (target === 0 ? 'down' : 'up')
          : (target === next.length - 1 ? 'up' : 'down')
        pendingFocusRef.current = { key: moved.key, action }
        updateDraft(next)
      }

      function addRow(match = '') {
        if (busy || !writable) return
        const row = { key: makeRowKey(), match, mode: 'proxy', host: '127.0.0.1', port: '7890' }
        pendingFocusRef.current = { key: row.key, field: 'match' }
        updateDraft(match ? [row, ...draft] : [...draft, row])
      }

      function addExact(provider, model) {
        if (busy || !writable) return
        const existing = draft.find(row => {
          const match = row.match.trim()
          const slash = match.indexOf('/')
          return slash !== -1 && match.slice(0, slash).toLowerCase() === provider.toLowerCase() && match.slice(slash + 1) === model
        })
        if (existing !== undefined) {
          pendingFocusRef.current = { key: existing.key, field: 'match' }
          focusPending()
        } else addRow(provider + '/' + model)
      }

      function removeRow(index) {
        if (busy || !writable) return
        const next = draft.filter((_, i) => i !== index)
        const neighbour = next[index] !== undefined ? next[index] : next[index - 1]
        pendingFocusRef.current = neighbour !== undefined
          ? { key: neighbour.key, action: 'remove' }
          : 'add'
        updateDraft(next)
      }

      function currentSnapshot() {
        const latest = form.getSnapshot()
        return latest.status === 'ready' && latest.writable === true && latest.revision === snap.revision
          && JSON.stringify(canonicalRules(latest.value?.rules)) === baselineKey
      }

      function requestConfirmation(action) {
        setConfirmation({ action, revision: snap.revision, baselineKey })
        setMessage(null)
      }

      function clearDraft() {
        setWorkingDraft(null)
        setShowErrors(false)
        setConfirmation(null)
      }

      async function save(overwrite = false) {
        if (busy || !writable || !dirty || !currentSnapshot() || (overwrite && !confirmOverwrite)) return
        if (hasErrors) {
          setShowErrors(true)
          setConfirmation(null)
          setMessage({ kind: 'error', text: t('fixErrors').replace('{n}', String(errorCount)) })
          const first = firstErrorLocation(draft, errors)
          if (first !== undefined) {
            pendingFocusRef.current = { key: draft[first.row].key, field: first.field }
            if (showErrors) focusPending()
          }
          return
        }
        if (externalChanged && !overwrite) {
          requestConfirmation('overwrite')
          return
        }
        setPendingAction('save')
        setMessage(null)
        setConfirmation(null)
        const payload = draftRules.map(row => row.mode === 'direct' ? row : { ...row, port: Number(row.port) })
        try {
          const accepted = await form.mutate([{ op: 'set', path: ['rules'], value: payload }], snap.revision)
          if (accepted) {
            clearDraft()
            setMessage({ kind: 'ok', text: t('saved') })
          } else {
            setMessage({ kind: 'error', text: t('saveFailed') })
          }
        } catch {
          setMessage({ kind: 'error', text: t('saveError') })
        } finally {
          setPendingAction(null)
        }
      }

      function discard() {
        if (busy || !dirty) return
        clearDraft()
        setMessage(null)
      }

      function requestReset() {
        if (busy || !writable || !hasOverride || !currentSnapshot()) return
        requestConfirmation('reset')
      }

      function cancelConfirmation() {
        setConfirmation(null)
        const trigger = confirmReset ? resetButtonRef.current : saveButtonRef.current
        trigger?.focus()
      }

      async function resetDefault() {
        if (busy || !confirmReset || !currentSnapshot()) return
        setPendingAction('reset')
        setMessage(null)
        try {
          const accepted = await form.mutate([{ op: 'unset', path: ['rules'] }], snap.revision)
          if (accepted) {
            clearDraft()
            setMessage({ kind: 'ok', text: t('resetDone') })
          } else {
            setMessage({ kind: 'error', text: t('resetFailed') })
          }
        } catch {
          setMessage({ kind: 'error', text: t('resetError') })
        } finally {
          setPendingAction(null)
        }
      }

      const children = [h('style', { key: 'style' }, CSS), h(Header, { key: 'header', t })]

      if (snap.status === 'loading') {
        children.push(h('p', { key: 'loading', className: 'dmp-hint', role: 'status' }, t('loading')))
        return h('div', { className: 'dmp-root' }, children)
      }
      if (snap.status === 'unavailable') {
        children.push(h('p', { key: 'unavailable', className: 'dmp-warning', role: 'status' }, t('unavailable')))
        return h('div', { className: 'dmp-root' }, children)
      }

      if (!writable) {
        children.push(h('p', { key: 'readonly', className: 'dmp-warning', role: 'status' }, t('readonly')))
      }

      children.push(h('details', { key: 'hints', className: 'dmp-guide' },
        h('summary', null, t('guide')),
        h('div', { className: 'dmp-hints' },
          h('p', { className: 'dmp-hint' }, t('matchHint')),
          h('p', { className: 'dmp-hint' }, t('hostHint')),
          h('p', { className: 'dmp-hint' }, t('note')),
          h('p', { className: 'dmp-hint' }, t('probeHint')),
        ),
      ))

      if (externalChanged) {
        children.push(h('p', { key: 'external', className: 'dmp-warning', role: 'status' }, t('externalChanged')))
      }

      const rowNodes = draft.map((row, index) => {
        const rowErrors = errors[index]
        const idBase = 'dmp-' + row.key
        const lockedByBusy = busy
        const lockedByReadOnly = !writable
        const direct = row.mode === 'direct'
        const describedByMatch = errorDescribedBy(row, 'match', rowErrors, showErrors)
        const describedByHost = errorDescribedBy(row, 'host', rowErrors, showErrors)
        const describedByPort = errorDescribedBy(row, 'port', rowErrors, showErrors)
        const invalidClass = field => (showErrors && rowErrors[field] !== undefined ? ' dmp-invalid' : '')
        return h('div', { key: row.key, className: 'dmp-rule', 'data-row-key': row.key, role: 'group', 'aria-label': t('title') + ' #' + (index + 1) },
          h('div', { className: 'dmp-rule-row' },
            h('div', { className: 'dmp-field dmp-field-match' },
              h('label', { className: 'dmp-field-label', htmlFor: idBase + '-match' }, t('columnMatch')),
              h('input', {
                id: idBase + '-match',
                type: 'text',
                className: 'dmp-input' + invalidClass('match'),
                value: row.match,
                placeholder: t('matchPlaceholder'),
                'data-field': 'match',
                'aria-invalid': showErrors && rowErrors.match !== undefined ? true : undefined,
                'aria-describedby': describedByMatch,
                disabled: lockedByBusy,
                readOnly: lockedByReadOnly,
                onChange: event => editRow(index, { match: event.target.value }),
              }),
              fieldError(row, 'match', rowErrors, showErrors),
            ),
            h('div', { className: 'dmp-field dmp-field-mode' },
              h('label', { className: 'dmp-field-label', htmlFor: idBase + '-mode' }, t('columnMode')),
              h('select', {
                id: idBase + '-mode',
                className: 'dmp-select',
                value: row.mode,
                'data-field': 'mode',
                disabled: lockedByBusy || lockedByReadOnly,
                onChange: event => editRow(index, { mode: event.target.value }),
              },
                h('option', { value: 'proxy' }, t('modeProxy')),
                h('option', { value: 'direct' }, t('modeDirect')),
              ),
            ),
            h('div', { className: 'dmp-field dmp-field-host' },
              h('label', { className: 'dmp-field-label', htmlFor: idBase + '-host' }, t('columnHost')),
              h('input', {
                id: idBase + '-host',
                type: 'text',
                className: 'dmp-input' + invalidClass('host'),
                value: row.host,
                placeholder: t('hostPlaceholder'),
                'data-field': 'host',
                'aria-invalid': showErrors && rowErrors.host !== undefined ? true : undefined,
                'aria-describedby': describedByHost,
                disabled: lockedByBusy || direct,
                readOnly: lockedByReadOnly || direct,
                onChange: event => editRow(index, { host: event.target.value }),
              }),
              fieldError(row, 'host', rowErrors, showErrors),
            ),
            h('div', { className: 'dmp-field dmp-field-port' },
              h('label', { className: 'dmp-field-label', htmlFor: idBase + '-port' }, t('columnPort')),
              h('input', {
                id: idBase + '-port',
                type: 'text',
                inputMode: 'numeric',
                className: 'dmp-input' + invalidClass('port'),
                value: row.port,
                placeholder: t('portPlaceholder'),
                'data-field': 'port',
                'aria-invalid': showErrors && rowErrors.port !== undefined ? true : undefined,
                'aria-describedby': describedByPort,
                disabled: lockedByBusy || direct,
                readOnly: lockedByReadOnly || direct,
                onChange: event => editRow(index, { port: event.target.value }),
              }),
              fieldError(row, 'port', rowErrors, showErrors),
            ),
          ),
          h('div', { className: 'dmp-rule-actions' },
            h('span', { className: 'dmp-rule-index' }, '#' + (index + 1)),
            h('button', {
              type: 'button',
              className: 'dmp-btn dmp-compact',
              'data-action': 'up',
              'aria-label': t('moveUp') + ' #' + (index + 1),
              title: t('moveUp'),
              disabled: lockedByBusy || lockedByReadOnly || index === 0,
              onClick: () => moveRow(index, -1),
            }, '↑'),
            h('button', {
              type: 'button',
              className: 'dmp-btn dmp-compact',
              'data-action': 'down',
              'aria-label': t('moveDown') + ' #' + (index + 1),
              title: t('moveDown'),
              disabled: lockedByBusy || lockedByReadOnly || index === draft.length - 1,
              onClick: () => moveRow(index, 1),
            }, '↓'),
            h('button', {
              type: 'button',
              className: 'dmp-btn dmp-danger dmp-compact',
              'data-action': 'remove',
              'aria-label': t('remove') + ' #' + (index + 1),
              disabled: lockedByBusy || lockedByReadOnly,
              onClick: () => removeRow(index),
            }, t('remove')),
            direct ? null : h(ProxyProbe, { t, connection, host: row.host.trim(), port: Number(row.port.trim()),
              disabled: lockedByBusy || rowErrors.host !== undefined || rowErrors.port !== undefined }),
          ),
        )
      })

      children.push(h('div', { key: 'card', className: 'dmp-card', ref: listRef },
        draft.length === 0
          ? h('div', { className: 'dmp-empty' }, t('empty'))
          : h('div', { className: 'dmp-rules' }, rowNodes),
      ))

      const toolbar = h('div', { key: 'toolbar', className: 'dmp-toolbar' },
        h('button', {
          type: 'button',
          className: 'dmp-btn',
          ref: addButtonRef,
          disabled: !writable || busy,
          onClick: () => addRow(),
        }, t('addRule')),
        h('span', { className: 'dmp-tag' }, hasOverride ? t('customized') : t('usingDefault')),
        h('span', { className: 'dmp-spacer' }),
        h('button', {
          type: 'button',
          className: 'dmp-btn',
          disabled: busy || !dirty,
          onClick: discard,
        }, t('discard')),
        h('button', {
          type: 'button',
          className: 'dmp-btn dmp-danger',
          ref: resetButtonRef,
          disabled: !writable || busy || !hasOverride,
          onClick: requestReset,
        }, t('reset')),
        h('button', {
          type: 'button',
          className: 'dmp-btn dmp-primary',
          ref: saveButtonRef,
          disabled: !writable || busy || !dirty,
          onClick: () => save(),
        }, pendingAction === 'save' ? t('saving') : t('save')),
      )
      children.push(toolbar)

      if (confirmReset || confirmOverwrite) {
        const title = t(confirmReset ? 'resetConfirmTitle' : 'overwriteConfirmTitle')
        children.push(h('div', {
          key: 'confirm',
          className: 'dmp-confirm',
          role: 'alertdialog',
          'aria-label': title,
          onKeyDown: event => {
            if (event.key === 'Escape') {
              event.stopPropagation()
              cancelConfirmation()
            }
          },
        },
          h('p', { className: 'dmp-confirm-title' }, title),
          h('p', { className: 'dmp-confirm-detail' }, t(confirmReset ? 'resetConfirmDetail' : 'overwriteConfirmDetail')),
          h('div', { className: 'dmp-confirm-actions' },
            h('button', {
              type: 'button',
              className: 'dmp-btn dmp-danger',
              disabled: busy,
              onClick: confirmReset ? resetDefault : () => save(true),
            }, confirmReset ? t(pendingAction === 'reset' ? 'resetting' : 'confirmReset') : t('confirmOverwrite')),
            h('button', {
              type: 'button',
              className: 'dmp-btn',
              ref: confirmCancelRef,
              disabled: busy,
              onClick: cancelConfirmation,
            }, t('cancel')),
          ),
        ))
      }

      if (message !== null) {
        const kindClass = message.kind === 'ok'
          ? ' dmp-status-ok'
          : message.kind === 'error' ? ' dmp-status-error' : ' dmp-status-info'
        children.push(h('p', {
          key: 'status',
          className: 'dmp-status' + kindClass,
          role: message.kind === 'error' ? 'alert' : 'status',
        }, message.text))
      }

      children.push(h(RoutePreview, { key: 'preview', t, connection, draftRules, revision: snap.revision, writable: writable && !busy, onAddExact: addExact }))
      children.push(h(RouteLogPanel, { key: 'logs', t, connection }))
      return h('div', { className: 'dmp-root' }, children)
    }

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-model-proxy-router: dictionaries')
      const t = ctx.locale.bind(NS)
      const form = ctx.configForms.get(ENTRY_ID)
      ctx.effect(() => ctx.configForms.whileServed([ENTRY_ID], () => ctx.slots.inject('settings.section', () => ctx.slots.register({
        name: 'settings.section',
        id: 'model-proxy',
        order: 55,
        label: () => t('nav'),
        locale: NS,
        inject: () => ({ form, connection: ctx.connection }),
      }, ModelProxySection))), 'dsh-model-proxy-router: settings section')
    }

    return { inject: ['slots', 'locale', 'configForms', 'connection'], apply }
  },
})
