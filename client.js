/**
 * dsh-model-proxy browser half: a settings page that edits the `model-proxy`
 * Host row's volatile `rules` through the shared configForms service.
 *
 * This module intentionally has no build step and imports no Harness Client
 * packages; it only uses React from the browser module table.
 */
window.__ModuleLoader__.load({
  id: 'dsh-model-proxy',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'modelProxy'
    const ENTRY_ID = 'model-proxy'
    const DRAFT_KEY = 'dsh-model-proxy:draft:v1'

    const zh = {
      nav: '模型代理',
      title: '模型代理端口',
      intro: '按提供商或模型为 DSH 的模型推理请求指定不同的 HTTP 代理端口。',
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
      resetConfirmDetail: '这会清除你的自定义规则并丢弃未保存的草稿，回到包内默认规则（openai → 127.0.0.1:44428）。',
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
      portPlaceholder: '例如 44428',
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
    }

    const en = {
      nav: 'Model proxy',
      title: 'Model proxy ports',
      intro: 'Route DSH model inference requests through different HTTP proxy ports by provider or model.',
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
      resetConfirmDetail: 'This clears your custom rules and discards the unsaved draft, returning to the package default (openai → 127.0.0.1:44428).',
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
      portPlaceholder: 'e.g. 44428',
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
    }

    const CSS = `
.dmp-root { display: flex; flex-direction: column; gap: 14px; font-size: 14px; line-height: 22px; color: var(--dsw-alias-label-primary); }
.dmp-header { display: flex; flex-direction: column; gap: 6px; }
.dmp-title { margin: 0; font-size: 16px; line-height: 24px; font-weight: 600; }
.dmp-intro { margin: 0; color: var(--dsw-alias-label-primary); }
.dmp-note { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.dmp-hints { display: flex; flex-direction: column; gap: 4px; }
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
        h('p', { className: 'dmp-note' }, props.t('note')),
      )
    }

    function ModelProxySection(props) {
      const t = props.t
      const form = props.form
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

      function addRow() {
        if (busy || !writable) return
        const row = { key: makeRowKey(), match: '', mode: 'proxy', host: '127.0.0.1', port: '' }
        pendingFocusRef.current = { key: row.key, field: 'match' }
        updateDraft([...draft, row])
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
        const payload = draft.map(row => (
          row.mode === 'direct'
            ? { match: row.match.trim(), mode: 'direct' }
            : { match: row.match.trim(), mode: 'proxy', host: row.host.trim(), port: Number(row.port.trim()) }
        ))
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

      children.push(h('div', { key: 'hints', className: 'dmp-hints' },
        h('p', { className: 'dmp-hint' }, t('matchHint')),
        h('p', { className: 'dmp-hint' }, t('hostHint')),
        h('p', { className: 'dmp-hint' }, t('effectiveHint')),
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
          onClick: addRow,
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

      return h('div', { className: 'dmp-root' }, children)
    }

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-model-proxy: dictionaries')
      const t = ctx.locale.bind(NS)
      const form = ctx.configForms.get(ENTRY_ID)
      ctx.effect(() => ctx.configForms.whileServed([ENTRY_ID], () => ctx.slots.inject('settings.section', () => ctx.slots.register({
        name: 'settings.section',
        id: 'model-proxy',
        order: 55,
        label: () => t('nav'),
        locale: NS,
        inject: () => ({ form }),
      }, ModelProxySection))), 'dsh-model-proxy: settings section')
    }

    return { inject: ['slots', 'locale', 'configForms'], apply }
  },
})
