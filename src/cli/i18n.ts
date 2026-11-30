/* oxlint-disable max-lines -- TODO: split this grandfathered oversized file. */

/**
 * CLI i18n: resolve locale from OPENCLAW_LANG or LANG or system UI language.
 * Use getText(key, fallbackEn, params?) so upstream can stay English-only;
 * zh-CN bundle is maintained separately for easy merge.
 */

export type CliLocale = "en" | "zh-CN";

let cachedLocale: CliLocale | null = null;
let cachedCanDisplayChinese: boolean | null = null;

/**
 * On Windows, LANG may not be set but the system UI language is zh-CN.
 * We do NOT gate on terminal code page — both 936 (GBK) and 65001 (UTF-8)
 * can render Chinese characters; encoding is a separate concern from locale.
 */
function windowsCanDisplayChinese(): boolean {
  return true;
}

export function resolveCliLocale(): CliLocale {
  if (cachedLocale !== null) {
    return cachedLocale;
  }
  // 1. Process env (explicit override from config or command line)
  //    与官方 wizard i18n 保持同一套变量（OPENCLAW_LOCALE / LC_MESSAGES 也认），
  //    这样一次设置对 CLI 帮助和 setup 向导同时生效。
  const raw =
    process.env.OPENCLAW_LANG?.trim() ||
    process.env.OPENCLAW_LOCALE?.trim() ||
    process.env.LC_ALL?.trim() ||
    process.env.LC_MESSAGES?.trim() ||
    process.env.LANG?.trim() ||
    "";
  const lower = raw.toLowerCase();
  if (lower.startsWith("zh_cn") || lower.startsWith("zh-cn") || lower === "zh") {
    if (cachedCanDisplayChinese === null) {
      cachedCanDisplayChinese = windowsCanDisplayChinese();
    }
    cachedLocale = cachedCanDisplayChinese ? "zh-CN" : "en";
    return cachedLocale;
  }
  if (lower.startsWith("zh_tw") || lower.startsWith("zh-tw")) {
    cachedLocale = "en";
    return "en";
  }
  // 2. 显式设置的语言变量存在但非 zh → 强制英文，不让系统语言覆盖用户选择
  if (raw) {
    cachedLocale = "en";
    return "en";
  }
  // 3. System UI language detection
  const osLang = detectOsLanguage();
  if (osLang === "zh-CN") {
    if (cachedCanDisplayChinese === null) {
      cachedCanDisplayChinese = windowsCanDisplayChinese();
    }
    cachedLocale = cachedCanDisplayChinese ? "zh-CN" : "en";
    return cachedLocale;
  }
  cachedLocale = "en";
  return "en";
}

function interpolate(template: string, params?: Record<string, string>): string {
  if (!params) {
    return template;
  }
  return template.replace(/\{(\w+)\}/g, (_, k) => params[k] ?? `{${k}}`);
}

/**
 * 官方基座没有 fork 内部的系统语言探测模块，这里用 Intl 自检系统语言。
 * 只关心是否 zh-CN；其余一律按 en 处理。
 */
function detectOsLanguage(): string | null {
  try {
    const loc = Intl.DateTimeFormat().resolvedOptions().locale;
    if (typeof loc === "string" && loc.toLowerCase().replace(/_/g, "-").startsWith("zh-cn")) {
      return "zh-CN";
    }
  } catch {
    // Intl 不可用时静默回落
  }
  return null;
}

/** zh-CN CLI strings (onboarding, wizard, help, banner, etc.). */
const ZH_CN: Record<string, string> = {
  // ---- Banner ----
  "banner.tagline": "一个 CLI 统治一切，再重启一次因为改了端口。",

  // ---- Help ----
  "help.usage": "用法：",
  "help.options": "选项：",
  "help.commands": "命令：",
  "help.subcommands_hint": "提示：带 * 的命令有子命令。运行 <command> --help 查看详情。",
  "help.examples": "示例：",
  "help.docs": "文档：",
  "help.display_help": "显示命令帮助",
  "help.dev_profile":
    "开发模式：隔离状态至 ~/.openclaw-dev，默认网关端口 19001，同时迁移衍生端口（浏览器/面板）",

  // ---- Update ----
  "update.available": "有可用更新{suffix}。运行：{cmd}",
  "update.startup.notify":
    "有可用更新（{tag}）：{version}（当前 {currentVersion}）。运行：{command}",
  "help.profile":
    "使用指定配置文件（将 OPENCLAW_STATE_DIR/OPENCLAW_CONFIG_PATH 隔离至 ~/.openclaw-<name>）",
  "help.log_level": "文件和控制台的全局日志级别覆盖（{levels}）",
  "help.no_color": "禁用 ANSI 颜色",

  // ---- Help examples ----
  "help.example.show_model_help": "查看 models 命令的详细帮助。",
  "help.example.login_whatsapp": "关联个人 WhatsApp Web 并显示二维码 + 连接日志。",
  "help.example.send_json": "通过 Web 会话发送并打印 JSON 结果。",
  "help.example.run_gateway": "运行 WebSocket 网关。",
  "help.example.dev_gateway": "运行开发网关（隔离状态/配置），地址 ws://127.0.0.1:19001。",
  "help.example.force_gateway": "杀死绑定在默认网关端口的所有进程，然后启动。",
  "help.example.gateway_control": "通过 WebSocket 控制网关。",
  "help.example.agent_deliver": "使用网关直接与代理对话，可选发送 WhatsApp 回复。",
  "help.example.send_telegram": "通过 Telegram Bot 发送消息。",

  // ---- Onboarding / wizard (existing) ----
  "onboarding.intro": "OpenClaw 初始化向导",
  "onboarding.risk.title": "安全",
  "onboarding.risk.body": [
    "安全提示 — 请阅读。",
    "",
    "OpenClaw 为兴趣项目，目前仍为 beta 版本，可能存在不完善之处。",
    "启用工具后，本机器人可读取文件并执行操作。恶意提示可能诱导其执行危险操作。",
    "",
    "若您不熟悉基本安全与访问控制，请勿运行 OpenClaw。",
    "在启用工具或对外暴露前，建议请有经验者协助。",
    "",
    "建议基线：",
    "- 配对/白名单 + 提及门控。",
    "- 沙箱 + 最小权限工具。",
    "- 勿将密钥放在代理可访问的文件系统中。",
    "- 对具备工具或不可信收件箱的机器人使用当前最强模型。",
    "",
    "请定期执行：",
    "openclaw security audit --deep",
    "openclaw security audit --fix",
    "",
    "必读：https://docs.openclaw.ai/gateway/security",
  ].join("\n"),
  "onboarding.risk.continue": "我理解其功能强大且存在固有风险。是否继续？",
  "onboarding.config.invalid.title": "配置无效",
  "onboarding.config.issues.title": "配置问题",
  "onboarding.config.outro": "配置无效。请先执行 `{command}` 修复后再重新运行初始化。",
  "onboarding.flow.message": "初始化模式",
  "onboarding.flow.quickstart": "快速开始",
  "onboarding.flow.quickstart.hint": "后续可通过 {command} 配置细节。",
  "onboarding.flow.manual": "手动",
  "onboarding.flow.manual.hint": "配置端口、网络、Tailscale 与认证等。",
  "onboarding.flow.invalid": "无效的 --flow（请使用 quickstart、manual 或 advanced）。",
  "onboarding.quickstart.remote_switch": "快速开始仅支持本地网关，已切换为手动模式。",
  "onboarding.existing.title": "检测到已有配置",
  "onboarding.config_handling.message": "配置处理方式",
  "onboarding.config_handling.keep": "沿用现有值",
  "onboarding.config_handling.modify": "更新数值",
  "onboarding.config_handling.reset": "重置",
  "onboarding.reset_scope.message": "重置范围",
  "onboarding.reset_scope.config": "仅配置",
  "onboarding.reset_scope.config_creds_sessions": "配置 + 凭据 + 会话",
  "onboarding.reset_scope.full": "完全重置（配置 + 凭据 + 会话 + 工作区）",
  "onboarding.helpers.setup_cancelled": "初始化已取消。",
  "onboarding.helpers.no_settings": "未检测到关键设置。",
  "onboarding.helpers.gateway.port": "网关端口",
  "onboarding.helpers.gateway.mode": "网关模式",
  "onboarding.helpers.gateway.bind": "网关绑定",
  "onboarding.helpers.gateway.remote.url": "远程网关 URL",

  // ---- Onboarding quickstart summary ----
  "onboarding.quickstart.bind.loopback": "Loopback（127.0.0.1）",
  "onboarding.quickstart.bind.lan": "局域网（LAN）",
  "onboarding.quickstart.bind.custom": "自定义 IP",
  "onboarding.quickstart.bind.tailnet": "Tailnet（Tailscale IP）",
  "onboarding.quickstart.bind.auto": "自动",
  "onboarding.quickstart.auth.token": "Token（默认）",
  "onboarding.quickstart.auth.password": "密码",
  "onboarding.quickstart.tailscale.off": "关闭",
  "onboarding.quickstart.tailscale.serve": "Serve",
  "onboarding.quickstart.tailscale.funnel": "Funnel",
  "onboarding.quickstart.keep": "保留你当前的网关设置：",
  "onboarding.quickstart.gateway_port": "网关端口",
  "onboarding.quickstart.gateway_bind": "网关绑定",
  "onboarding.quickstart.gateway_custom_ip": "网关自定义 IP",
  "onboarding.quickstart.gateway_auth": "网关认证",
  "onboarding.quickstart.tailscale_exposure": "Tailscale 暴露",
  "onboarding.quickstart.direct_channels": "直连聊天渠道。",

  // ---- Onboarding mode selection ----
  "onboarding.mode.message": "你想设置什么？",
  "onboarding.mode.local": "本地网关（本机）",
  "onboarding.mode.remote": "远程网关（仅信息）",
  "onboarding.mode.gateway_reachable": "网关可达（{url}）",
  "onboarding.mode.no_gateway": "未检测到网关（{url}）",
  "onboarding.mode.no_remote_url": "尚未配置远程 URL",
  "onboarding.mode.remote_reachable": "网关可达（{url}）",
  "onboarding.mode.remote_unreachable": "已配置但不可达（{url}）",
  "onboarding.mode.remote_configured": "远程网关已配置。",

  // ---- Onboarding workspace ----
  "onboarding.workspace.message": "工作目录",

  // ---- Onboarding skip notes ----
  "onboarding.skip.channels.body": "跳过渠道设置。",
  "onboarding.skip.channels.title": "渠道",
  "onboarding.skip.skills.body": "跳过技能设置。",
  "onboarding.skip.skills.title": "技能",

  // ---- Health / error messages ----
  "health.failed": "健康检查失败：",
  "health.failed.short": "健康检查失败",

  // ---- Daemon install ----
  "daemon.install.gateway_check_failed": "网关服务检查失败：{error}",
  "daemon.install.already_installed": "网关服务已{status}。",
  "daemon.install.reinstall_hint": "如需重新安装：{cmd}",
  "daemon.install.invalid_port": "无效端口",
  "daemon.install.nix_detected": "检测到 Nix 模式；服务安装已禁用。",
  "daemon.install.invalid_runtime": '无效的 --runtime（使用 "node" 或 "bun"）',
  "daemon.install.no_token_warn": "未找到网关令牌。已自动生成并保存到配置。",
  "daemon.install.config_invalid_skip": "警告：配置文件存在但无效；跳过令牌持久化。",
  "daemon.install.persist_token_failed": "警告：无法将令牌持久化到配置：{error}",

  // ---- Daemon install error hint ----
  "daemon.install.hint.win32":
    "提示：请以管理员身份重新运行 PowerShell（开始 → 输入 PowerShell → 右键 → 以管理员身份运行），或跳过服务安装。",
  "daemon.install.hint.other": "提示：修复错误后重新运行 {cmd}。",

  // ---- Doctor UI ----
  "doctor.ui.missing": "- 控制界面资源缺失。\n- 运行：pnpm ui:build",
  "doctor.ui.skipped_no_sources": "跳过 UI 构建：ui/ 源码不存在。",
  "doctor.ui.build_confirm": "现在构建控制界面资源？",
  "doctor.ui.building": "正在构建控制界面资源...（可能需要一点时间）",
  "doctor.ui.build_complete": "UI 构建完成。",
  "doctor.ui.build_failed": "UI 构建失败（退出码 {code}）。",
  "doctor.ui.stale_header": "UI 资源比协议模式旧。\n上次构建以来的功能变更：",
  "doctor.ui.rebuild_confirm": "立即重新构建 UI？（检测到协议不匹配，需要更新）",
  "doctor.ui.skipped_no_sources_rebuild": "跳过 UI 重新构建：ui/ 源码不存在。",
  "doctor.ui.rebuilding": "正在重新构建过期的 UI 资源...（可能需要一点时间）",
  "doctor.ui.rebuild_complete": "UI 重新构建完成。",
  "doctor.ui.rebuild_failed": "UI 重新构建失败（退出码 {code}）。",

  // ---- Gateway control-ui ----
  "gateway.control_ui.not_found_at":
    "在 {path} 未找到控制界面资源。请运行 `pnpm ui:build` 构建（自动安装 UI 依赖），或更新 gateway.controlUi.root。",
  "gateway.control_ui.not_found":
    "未找到控制界面资源。请运行 `pnpm ui:build` 构建（自动安装 UI 依赖），或在开发时运行 `pnpm ui:dev`。",

  // ---- Control UI build (configure wizard 完成后的自动构建提示) ----
  "control_ui.build.missing": "未找到控制界面资源",
  "control_ui.build.missing_at": "在 {path} 未找到控制界面资源",
  "control_ui.build.build_hint": "{hint}。请运行 `pnpm ui:build` 构建（自动安装 UI 依赖）。",
  "control_ui.build.script_unavailable": "控制界面资源缺失，但 {path} 不可用。",
  "control_ui.build.building_main_first": "控制界面资源缺失；先构建主项目（build）…",
  "control_ui.build.main_build_failed": "主项目构建失败：{detail}。继续构建 UI…",
  "control_ui.build.building_ui": "正在构建 UI（ui:build，自动安装 UI 依赖）…",
  "control_ui.build.ui_build_failed": "控制界面构建失败：{detail}",
  "control_ui.build.completed_missing": "控制界面构建完成，但 {path} 仍缺失。",

  // ---- Skills CLI ----
  "skills.list.tip": "提示：使用 `npx clawhub` 搜索、安装和同步技能。",

  // ---- Configure channels ----
  "configure.channels.tip": "提示：运行 {cmd} 查看已配置和已启用的渠道。",

  // ---- Doctor state integrity ----
  "doctor.state.backup_tip": "- 提示：将工作区备份到私有 git 仓库（GitHub 或 GitLab）。",

  // ---- Gateway status ----
  "gateway.status.mdns_tip":
    "提示：如果网关在远程，mDNS 无法跨网络工作；请使用 Wide-Area Bonjour（拆分 DNS）或 SSH 隧道。",

  // ---- Message format ----
  "message.format.json_tip": "提示：使用 --json 获取完整输出。",

  // ---- Onboard skills tip ----
  "onboard.skills.tip": "提示：运行 {cmd} 查看技能和要求。",

  // ---- Uninstall ----
  "uninstall.workspace_preserved": "提示：工作区已保留。如需删除请重新运行 --workspace。",

  // ---- Tailscale ----
  "tailscale.funnel_tip":
    "提示：Funnel 对于 OpenClaw 是可选的。您可以在没有 Funnel 的情况下继续运行 Web 网关：{cmd}",

  // ---- Configure wizard ----
  "configure.intro": "OpenClaw 配置向导",
  "configure.existing.title": "检测到已有配置",
  "configure.invalid.title": "配置无效",
  "configure.config_issues.title": "配置问题",
  "configure.invalid.outro": "配置无效。请先运行 `{command}` 修复后再重新运行配置。",
  "configure.section_select.message": "选择要配置的模块",
  "configure.section.continue": "继续",
  "configure.section.continue_done": "已完成",
  "configure.section.continue_skip": "暂不配置",
  "configure.channels.message": "渠道",
  "configure.channels.configure.label": "配置/关联",
  "configure.channels.configure.hint": "添加/更新渠道；禁用未选择的账号",
  "configure.channels.remove.label": "移除渠道配置",
  "configure.channels.remove.hint": "从配置中删除令牌 + 设置（凭据仍保留在磁盘上）",
  "configure.web_search.note_title": "Web 搜索",
  "configure.web_search.note_body":
    "Web 搜索让代理可以使用 `web_search` 工具在线查询信息。\n需要 Brave Search API 密钥（可存入配置或设置 BRAVE_API_KEY 环境变量）。\n文档：https://docs.openclaw.ai/tools/web",
  "configure.web_search.enable.message": "启用 web_search（Brave Search）？",
  "configure.web_search.no_key.title": "Web 搜索",
  "configure.web_search.no_key.body":
    "未存储密钥，web_search 将保持不可用。\n在此存储密钥或设置 BRAVE_API_KEY 环境变量。\n文档：https://docs.openclaw.ai/tools/web",
  "configure.web_fetch.enable.message": "启用 web_fetch（无密钥 HTTP 抓取）？",
  "configure.mode_select.message": "网关运行位置",
  "configure.mode.local.label": "本地（本机）",
  "configure.mode.remote.label": "远程（仅信息）",
  "configure.workspace.message": "工作区目录",
  "configure.gateway_port.message": "网关端口（服务安装时使用）",
  "configure.gateway.port.message": "网关端口",
  "configure.gateway.bind.message": "网关绑定模式",
  "configure.gateway.bind.loopback": "回环（仅本地）",
  "configure.gateway.bind.loopback.hint": "绑定到 127.0.0.1 — 安全，仅本地访问",
  "configure.gateway.bind.tailnet": "Tailnet（Tailscale IP）",
  "configure.gateway.bind.tailnet.hint": "仅绑定到您的 Tailscale IP（100.x.x.x）",
  "configure.gateway.bind.auto": "自动（回环 → LAN）",
  "configure.gateway.bind.auto.hint": "优先使用回环地址；不可用时回退到所有接口",
  "configure.gateway.bind.lan": "LAN（所有接口）",
  "configure.gateway.bind.lan.hint": "绑定到 0.0.0.0 — 网络中任意设备均可访问",
  "configure.gateway.bind.custom": "自定义 IP",
  "configure.gateway.bind.custom.hint": "指定具体 IP 地址，不可用时回退到 0.0.0.0",
  "configure.gateway.custom_ip.message": "自定义 IP 地址",
  "configure.gateway.auth.message": "网关认证方式",
  "configure.gateway.auth.token": "令牌",
  "configure.gateway.auth.token.hint": "推荐默认值",
  "configure.gateway.auth.password": "密码",
  "configure.gateway.auth.trusted_proxy": "受信代理",
  "configure.gateway.auth.trusted_proxy.hint": "位于反向代理之后（Pomerium、Caddy、Traefik 等）",
  "configure.gateway.tailscale.message": "Tailscale 暴露方式",
  "configure.gateway.tailscale.reset.message": "退出时重置 Tailscale serve/funnel？",
  "configure.gateway.tailscale.conflict_auth":
    "受信代理认证与 Tailscale serve/funnel 不兼容，已禁用 Tailscale。",
  "configure.gateway.token.message": "网关令牌（留空自动生成）",
  "configure.gateway.password.message": "网关密码",
  "configure.gateway.trusted_proxy.note_title": "受信代理认证",
  "configure.gateway.trusted_proxy.note_body":
    "受信代理模式：OpenClaw 信任来自反向代理的用户身份。\n代理必须认证用户并通过请求头传递身份信息。\n仅来自指定代理 IP 的请求会被信任。\n\n常见用途：Pomerium、Caddy + OAuth、Traefik + forward auth\n文档：https://docs.openclaw.ai/gateway/trusted-proxy-auth",
  "configure.gateway.trusted_proxy.header.message": "用户身份标识请求头",
  "configure.gateway.trusted_proxy.headers.message": "必需请求头（逗号分隔，可选）",
  "configure.gateway.trusted_proxy.users.message": "允许的用户（逗号分隔，留空=所有认证用户）",
  "configure.gateway.trusted_proxy.ips.message": "受信代理 IP（逗号分隔）",
  "configure.gateway.tailscale.conflict_bind":
    "Tailscale 要求 bind=loopback。已将绑定模式调整为回环。",
  "configure.gateway.tailscale.funnel_password": "Tailscale funnel 需使用密码认证。",
  "configure.gateway.tailscale.missing_bin_title": "Tailscale 警告",
  "configure.gateway.tailscale.docs_title": "Tailscale",
  "configure.gateway.trusted_proxy.header.required": "必须提供用户标识请求头",
  "configure.gateway.trusted_proxy.ips.required": "至少需要一个受信任的代理 IP",
  "configure.gateway-auth.anthropic_oauth_models": "Anthropic OAuth 模型",

  // ---- configure.wizard.ts ----
  "configure.update_intro": "OpenClaw 更新向导",
  "configure.web_search.key.keep_message":
    "Brave 搜索 API 密钥（留空则保留当前值或使用 BRAVE_API_KEY）",
  "configure.web_search.key.paste_message":
    "Brave 搜索 API 密钥（粘贴到此处；留空则使用 BRAVE_API_KEY）",
  "configure.web_search.key.keep_placeholder": "留空以保留当前值",
  "configure.gateway_port.invalid": "无效端口",

  // ---- configure.daemon.ts ----
  "configure.daemon.already_installed.message": "网关服务已安装",
  "configure.daemon.action.restart": "重启",
  "configure.daemon.action.reinstall": "重新安装",
  "configure.daemon.action.skip": "跳过",
  "configure.daemon.progress.service": "网关服务",
  "configure.daemon.progress.restarting": "正在重启网关服务…",
  "configure.daemon.progress.restarted": "网关服务已重启。",
  "configure.daemon.progress.uninstalling": "正在卸载网关服务…",
  "configure.daemon.progress.uninstalled": "网关服务已卸载。",
  "configure.daemon.runtime_select.message": "网关服务运行时",
  "configure.daemon.progress.preparing": "正在准备网关服务…",
  "configure.daemon.progress.installing": "正在安装网关服务…",
  "configure.daemon.progress.installed": "网关服务已安装。",
  "configure.daemon.progress.install_failed": "网关服务安装失败。",
  "configure.daemon.install_failed.body": "网关服务安装失败：",
  "configure.daemon.title": "网关",
  "configure.daemon.linger.reason":
    "Linux 安装使用 systemd 用户服务。若未启用 lingering，systemd 会在注销/空闲时停止用户会话并杀死网关。",

  // ---- configure.channels.ts ----
  "configure.channels.none_found": "在 openclaw.json 中未找到频道配置。",
  "configure.channels.remove.title": "移除频道",
  "configure.channels.remove_which.message": "移除哪个频道配置？",
  "configure.channels.done": "完成",
  "configure.channels.confirm_delete.message": "从 {path} 中删除 {label} 配置？",
  "configure.channels.removed.body": "{label} 已从配置中移除。",
  "configure.channels.removed.note": "注意：磁盘上的凭据/会话保持不变。",
  "configure.channels.removed.title": "频道已移除",

  // ---- setup.ts ----
  "setup.wrote_config": "已写入 {path}",
  "setup.workspace_suffix": "（设置 agents.defaults.workspace）",
  "setup.config_ok": "配置正常：{path}",
  "setup.workspace_ok": "工作区正常：{path}",
  "setup.sessions_ok": "会话正常：{path}",

  // ---- onboarding.finalize.ts ----
  "onboarding.finalize.systemd_unavailable": "Systemd 用户服务不可用。跳过滞留检查和服务安装。",
  "onboarding.finalize.systemd_title": "Systemd",
  "onboarding.finalize.linger_reason":
    "Linux 安装默认使用 systemd 用户服务。如果不启用滞留（linger），systemd 会在注销/闲置时停止用户会话并杀掉 Gateway。",
  "onboarding.finalize.install_service": "安装 Gateway 服务（推荐）",
  "onboarding.finalize.systemd_skip_service":
    "Systemd 用户服务不可用；跳过服务安装。请使用你的容器管理器或 `docker compose up -d`。",
  "onboarding.finalize.service_title": "Gateway 服务",
  "onboarding.finalize.service_runtime": "Gateway 服务运行时",
  "onboarding.finalize.runtime_quickstart": "快速开始使用 Node 作为 Gateway 服务（稳定且受支持）。",
  "onboarding.finalize.service_installed": "Gateway 服务已安装",
  "onboarding.finalize.service.restart": "重启",
  "onboarding.finalize.service.reinstall": "重新安装",
  "onboarding.finalize.service.skip": "跳过",
  "onboarding.finalize.service.restarted": "Gateway 服务已重启。",
  "onboarding.finalize.service.restarting": "正在重启 Gateway 服务…",
  "onboarding.finalize.service.uninstalled": "Gateway 服务已卸载。",
  "onboarding.finalize.service.uninstalling": "正在卸载 Gateway 服务…",
  "onboarding.finalize.service.preparing": "正在准备 Gateway 服务…",
  "onboarding.finalize.service.installing": "正在安装 Gateway 服务…",
  "onboarding.finalize.service.install_failed": "Gateway 服务安装失败。",
  "onboarding.finalize.service.installed": "Gateway 服务已安装。",
  "onboarding.finalize.service.install_failed_detail": "Gateway 服务安装失败：{error}",
  "onboarding.finalize.gateway_title": "Gateway",
  "onboarding.finalize.health_check_help": "健康检查帮助",
  "onboarding.finalize.docs_label": "文档：",
  "onboarding.finalize.optional_apps.header": "为额外功能添加节点：",
  "onboarding.finalize.optional_apps.macos": "- macOS 应用（系统 + 通知）",
  "onboarding.finalize.optional_apps.ios": "- iOS 应用（相机/画布）",
  "onboarding.finalize.optional_apps.android": "- Android 应用（相机/画布）",
  "onboarding.finalize.optional_apps.title": "可选应用",
  "onboarding.finalize.tui.defining": "这一步是让你的智能体变成“你”的决定性操作。",
  "onboarding.finalize.tui.take_time": "请慢慢来。",
  "onboarding.finalize.tui.more_tell": "你告诉它的越多，体验就越好。",
  "onboarding.finalize.tui.wake": "我们将发送：“醒醒，我的朋友！”",
  "onboarding.finalize.tui.title": "启动 TUI（最佳选择！）",
  "onboarding.finalize.tui.wake_message": "醒醒，我的朋友！",
  "onboarding.finalize.token.shared_auth": "Gateway 令牌：Gateway 与控制界面的共享认证。",
  "onboarding.finalize.token.stored":
    "存储位置：~/.openclaw/openclaw.json (gateway.auth.token) 或 OPENCLAW_GATEWAY_TOKEN。",
  "onboarding.finalize.token.view": "查看令牌：{command}",
  "onboarding.finalize.token.generate": "生成令牌：{command}",
  "onboarding.finalize.token.webui_copy":
    "Web UI 会在此浏览器的 localStorage（openclaw.control.settings.v1）中保存一份副本。",
  "onboarding.finalize.token.open_dashboard": "随时打开仪表板：{command}",
  "onboarding.finalize.token.paste":
    "如果提示：将令牌粘贴到控制界面设置中（或使用带令牌的仪表板 URL）。",
  "onboarding.finalize.token.title": "令牌",
  "onboarding.finalize.hatch.message": "你想如何孵化你的机器人？",
  "onboarding.finalize.hatch.tui": "在 TUI 中孵化（推荐）",
  "onboarding.finalize.hatch.web": "打开 Web UI",
  "onboarding.finalize.hatch.later": "稍后再做",
  "onboarding.finalize.dashboard.link": "仪表板链接（带令牌）：{url}",
  "onboarding.finalize.dashboard.opened": "已在浏览器中打开。保留该标签页以控制 OpenClaw。",
  "onboarding.finalize.dashboard.copy": "请在本机的浏览器中复制/粘贴此 URL 以控制 OpenClaw。",
  "onboarding.finalize.dashboard.title": "仪表板已就绪",
  "onboarding.finalize.later.when_ready": "准备好后：{command}",
  "onboarding.finalize.later.title": "稍后",
  "onboarding.finalize.skip_ui": "跳过控制界面/TUI 提示。",
  "onboarding.finalize.control_ui_title": "控制界面",
  "onboarding.finalize.workspace_backup.body": "备份你的智能体工作区。",
  "onboarding.finalize.workspace_backup.title": "工作区备份",
  "onboarding.finalize.security.body":
    "在电脑上运行智能体有风险——请加固你的配置：https://docs.openclaw.ai/security",
  "onboarding.finalize.security.title": "安全",
  "onboarding.finalize.web_search.enabled":
    "已启用 Web 搜索，因此你的智能体可以在需要时在线查找信息。",
  "onboarding.finalize.web_search.key_config":
    "API 密钥：已存储在配置中（tools.web.search.apiKey）。",
  "onboarding.finalize.web_search.key_env":
    "API 密钥：通过 BRAVE_API_KEY 环境变量（Gateway 环境）提供。",
  "onboarding.finalize.web_search.need_key": "如果你希望智能体能够搜索网络，就需要一个 API 密钥。",
  "onboarding.finalize.web_search.brave":
    "OpenClaw 使用 Brave Search 作为 `web_search` 工具。没有 Brave Search API 密钥，Web 搜索将无法工作。",
  "onboarding.finalize.web_search.setup_interactive": "以交互方式设置：",
  "onboarding.finalize.web_search.run": "- 运行：{command}",
  "onboarding.finalize.web_search.enable_paste":
    "- 启用 web_search 并粘贴你的 Brave Search API 密钥",
  "onboarding.finalize.web_search.alternative":
    "替代方案：在 Gateway 环境中设置 BRAVE_API_KEY（无需修改配置）。",
  "onboarding.finalize.web_search.title": "Web 搜索（可选）",
  "onboarding.finalize.what_now.body":
    "接下来做什么：https://openclaw.ai/showcase （“大家都在构建什么”）。",
  "onboarding.finalize.what_now.title": "接下来做什么",
  "onboarding.finalize.outro.opened": "初始化完成。仪表板已打开；保留该标签页以控制 OpenClaw。",
  "onboarding.finalize.outro.seeded":
    "初始化完成。Web UI 已在后台预载；随时可通过上面的仪表板链接打开。",
  "onboarding.finalize.outro.done": "初始化完成。使用上面的仪表板链接来控制 OpenClaw。",

  // ---- onboarding.gateway-config.ts ----
  "onboarding.gateway.port.message": "网关端口",
  "onboarding.gateway.port.invalid": "无效端口",
  "onboarding.gateway.bind.message": "网关绑定",
  "onboarding.gateway.bind.loopback": "回环（127.0.0.1）",
  "onboarding.gateway.bind.lan": "LAN（0.0.0.0）",
  "onboarding.gateway.bind.tailnet": "Tailnet（Tailscale IP）",
  "onboarding.gateway.bind.auto": "自动（回环 → LAN）",
  "onboarding.gateway.bind.custom": "自定义 IP",
  "onboarding.gateway.custom_ip.message": "自定义 IP 地址",
  "onboarding.gateway.custom_ip.placeholder": "192.168.1.100",
  "onboarding.gateway.auth.message": "网关认证",
  "onboarding.gateway.auth.token": "令牌",
  "onboarding.gateway.auth.token.hint": "推荐默认值（本地 + 远程）",
  "onboarding.gateway.auth.password": "密码",
  "onboarding.gateway.tailscale.message": "Tailscale 暴露方式",
  "onboarding.gateway.tailscale.warning_title": "Tailscale 警告",
  "onboarding.gateway.tailscale.title": "Tailscale",
  "onboarding.gateway.tailscale.reset.message": "退出时重置 Tailscale serve/funnel？",
  "onboarding.gateway.tailscale.conflict_bind":
    "Tailscale 要求 bind=loopback。正在将绑定调整为回环。",
  "onboarding.gateway.tailscale.funnel_password": "Tailscale funnel 需要使用密码认证。",
  "onboarding.gateway.note_title": "提示",
  "onboarding.gateway.token.message": "网关令牌（留空自动生成）",
  "onboarding.gateway.token.placeholder": "多机或非回环访问时需要",
  "onboarding.gateway.password.message": "网关密码",

  // ---- onboarding.completion.ts ----
  "onboarding.completion.reload.powershell": "重启你的 shell（或重新加载 PowerShell 配置文件）。",
  "onboarding.completion.reload.profile": "重启你的 shell 或运行：source {profileHint}",
  "onboarding.completion.enable": "为 {cliName} 启用 {shell} shell 自动补全？",
  "onboarding.completion.cache_failed":
    "生成自动补全缓存失败。之后可运行 `{cliName} completion --install`。",
  "onboarding.completion.title": "Shell 自动补全",
  "onboarding.completion.installed": "Shell 自动补全已安装。{hint}",

  // ---- clack-prompter.ts ----
  "clack.cancelled": "安装已取消。",

  // ---- onboarding second batch: model/helpers/channels/skills/hooks ----
  "onboarding.model.default": "默认模型",
  "onboarding.model.manual.blank_keep": "默认模型（留空则保持不变）",
  "onboarding.model.manual.placeholder": "提供商/模型",
  "onboarding.model.manual.required": "必填",
  "onboarding.model.filter_provider": "按提供商筛选模型",
  "onboarding.model.filter_provider.all": "所有提供商",
  "onboarding.model.provider_model_count": "{count} 个模型",
  "onboarding.model.keep_current": "保持当前（{model}）",
  "onboarding.model.keep_current_default": "保持当前（默认：{model}）",
  "onboarding.model.keep_current_resolves": "解析为 {model}",
  "onboarding.model.current_not_catalog": "当前（不在目录中）",
  "onboarding.model.enter_manual": "手动输入模型",
  "onboarding.model.vllm": "vLLM（自定义）",
  "onboarding.model.vllm.hint": "输入 vLLM URL + API 密钥 + 模型",
  "onboarding.model.vllm.need_agent_dir": "vLLM 设置需要代理目录上下文。",
  "onboarding.model.vllm.not_available": "vLLM 不可用",
  "onboarding.model.hint.reasoning": "推理",
  "onboarding.model.hint.alias": "别名：{aliases}",
  "onboarding.model.hint.auth_missing": "缺少认证",
  "onboarding.model.hint.ctx": "上下文长度 {size}",
  "onboarding.model.allowlist.text": "允许列表模型（逗号分隔的提供商/模型；留空则保持当前）",
  "onboarding.model.allowlist.allowed_not_catalog": "允许（不在目录中）",
  "onboarding.model.allowlist.configured_not_catalog": "已配置（不在目录中）",
  "onboarding.model.allowlist.clear_confirm": "清空模型允许列表？（显示所有模型）",
  "onboarding.model.fallbacks.message": "备用模型（当主模型失败时使用）",
  "onboarding.model.fallbacks.keep": "保持当前备用模型",
  "onboarding.model.fallbacks.choose": "选择备用模型（多选）",
  "onboarding.model.fallbacks.clear": "清空所有备用模型",
  "onboarding.model.fallbacks.configured_not_catalog": "已配置（不在目录中）",
  "onboarding.model.fallbacks.same_provider": "同提供商（{provider}）",
  "onboarding.model.fallbacks.select": "选择备用模型（优先级 = 列表顺序）",
  "onboarding.helpers.required": "必填",
  "onboarding.helpers.password_literal": '不能是字面字符串 "undefined" 或 "null"',
  "onboarding.helpers.ssh.no_gui": "未检测到图形界面。请从您的电脑打开：",
  "onboarding.helpers.ssh.then_open": "然后打开：",
  "onboarding.helpers.ssh.docs": "文档：",
  "onboarding.helpers.workspace_ok": "工作区正常：{dir}",
  "onboarding.helpers.sessions_ok": "会话正常：{dir}",
  "onboarding.helpers.trash.moved": "已移到废纸篓：{path}",
  "onboarding.helpers.trash.failed": "移入废纸篓失败（请手动删除）：{path}",
  "onboarding.helpers.unknown_error": "未知错误",
  "onboarding.channels.account.default": "默认（主要）",
  "onboarding.channels.configured.update": "修改设置",
  "onboarding.channels.configured.disable": "禁用（保留配置）",
  "onboarding.channels.configured.delete": "删除配置",
  "onboarding.channels.configured.skip": "跳过（保持原样）",
  "onboarding.channels.configured.message": "{label} 已配置。你想怎么处理？",
  "onboarding.channels.removeAccount.message": "{label} 账户",
  "onboarding.channels.status.configuredDisabled": "已配置（插件已禁用）",
  "onboarding.channels.status.notConfigured": "未配置",
  "onboarding.channels.status.configuredDisabledHint": "已配置 · 插件已禁用",
  "onboarding.channels.status.notConfiguredHint": "未配置",
  "onboarding.channels.status.installToEnable": "安装插件以启用",
  "onboarding.channels.status.pluginInstall": "插件 · 安装",
  "onboarding.channels.status.title": "渠道状态",
  "onboarding.channels.primer.body":
    'DM 安全：默认为配对模式；未知 DM 会收到配对码。\n批准操作：openclaw pairing approve <channel> <code>\n公开 DM 需要 dmPolicy="open" + allowFrom=["*"]。\n多用户 DM：运行 openclaw config set session.dmScope "per-channel-peer"（或对多账户渠道用 "per-account-channel-peer"）以隔离会话。\n文档：channels/pairing\n\n<拼接的渠道列表行>',
  "onboarding.channels.primer.title": "渠道如何工作",
  "onboarding.channels.dm.confirm": "现在配置 DM 访问策略？（默认：配对）",
  "onboarding.channels.dm.policyBody":
    '默认：配对（未知 DM 会收到配对码）。\n批准：openclaw pairing approve <channel> <code>\n白名单 DM：policy.policyKey="allowlist" + policy.allowFromKey 条目。\n公开 DM：policy.policyKey="open" + policy.allowFromKey 包含 "*"。\n多用户 DM：运行 openclaw config set session.dmScope "per-channel-peer"（或对多账户渠道用 "per-account-channel-peer"）以隔离会话。\n文档：channels/pairing',
  "onboarding.channels.dm.policyTitle": "{label} DM 访问",
  "onboarding.channels.dm.policyMessage": "{label} DM 策略",
  "onboarding.channels.dm.pairing": "配对（推荐）",
  "onboarding.channels.dm.allowlist": "白名单（仅限特定用户）",
  "onboarding.channels.dm.open": "公开（公开的入站 DM）",
  "onboarding.channels.dm.disabled": "禁用（忽略 DM）",
  "onboarding.channels.configurePrompt": "现在配置聊天渠道？",
  "onboarding.channels.hint.pluginDisabled": "插件已禁用",
  "onboarding.channels.hint.pluginsDisabled": "插件已禁用",
  "onboarding.channels.hint.disabled": "已禁用",
  "onboarding.channels.setup.cannotEnable": "无法启用 {channel}：{reason}。",
  "onboarding.channels.setup.title": "渠道设置",
  "onboarding.channels.setup.pluginNotAvailable": "{channel} 插件不可用。",
  "onboarding.channels.setup.noOnboarding": "{channel} 尚不支持引导设置。",
  "onboarding.channels.remove.noDelete": "{label} 不支持删除配置条目。",
  "onboarding.channels.remove.title": "移除渠道",
  "onboarding.channels.remove.confirm": '删除 {label} 账户 "{accountLabel}"？',
  "onboarding.channels.select.quickstart": "选择渠道（快速开始）",
  "onboarding.channels.skipNow": "暂时跳过",
  "onboarding.channels.quickstart.skipHint": "稍后可通过 `{command}` 添加渠道",
  "onboarding.channels.select.message": "选择一个渠道",
  "onboarding.channels.finished": "已完成",
  "onboarding.channels.doneHint": "完成",
  "onboarding.channels.selected.title": "已选渠道",
  "onboarding.skills.hint.install": "安装",
  "onboarding.skills.status.eligible": "可安装：{count}",
  "onboarding.skills.status.missing": "缺少依赖：{count}",
  "onboarding.skills.status.unsupported": "当前系统不支持：{count}",
  "onboarding.skills.status.blocked": "被白名单阻止：{count}",
  "onboarding.skills.status.title": "技能状态",
  "onboarding.skills.configurePrompt": "现在配置技能？（推荐）",
  "onboarding.skills.installMissingPrompt": "安装缺失的技能依赖",
  "onboarding.skills.skipNow": "暂时跳过",
  "onboarding.skills.installMissingSkipHint": "继续而不安装依赖",
  "onboarding.skills.brew.body1": "许多技能依赖通过 Homebrew 提供。",
  "onboarding.skills.brew.body2": "没有 brew，你需要手动从源码构建或下载发行版本。",
  "onboarding.skills.brew.title": "建议安装 Homebrew",
  "onboarding.skills.brew.showInstall": "显示 Homebrew 安装命令？",
  "onboarding.skills.brew.runLabel": "运行：",
  "onboarding.skills.brew.installTitle": "安装 Homebrew",
  "onboarding.skills.nodeManagerPrompt": "技能安装偏好的 node 管理器",
  "onboarding.skills.progress.installing": "正在安装 {name}…",
  "onboarding.skills.progress.installedWarnings": "已安装 {name}（含警告）",
  "onboarding.skills.progress.installed": "已安装 {name}",
  "onboarding.skills.progress.exitCode": " （退出码 {code}）",
  "onboarding.skills.progress.installFailed": "安装失败：{name}{code}{detail}",
  "onboarding.skills.env.setPrompt": "为 {name} 设置 {env}？",
  "onboarding.skills.env.enter": "输入 {env}",
  "onboarding.skills.env.required": "必填",
  "onboarding.hooks.intro.body":
    "触发事件让你在发出代理命令时自动化操作。\n示例：当你发出 /new 或 /reset 时将会话上下文保存到记忆。\n\n了解更多：https://docs.openclaw.ai/automation/hooks",
  "onboarding.hooks.intro.title": "触发事件",
  "onboarding.hooks.none.body": "未找到符合条件的触发事件。稍后可在配置中配置触发事件。",
  "onboarding.hooks.none.title": "没有可用的触发事件",
  "onboarding.hooks.enablePrompt": "启用触发事件？",
  "onboarding.hooks.skipNow": "暂时跳过",
  "onboarding.hooks.configured.body":
    "已启用 {count} 个触发事件{s}：{names}\n\n稍后可通过以下命令管理触发事件：\n  {listCmd}\n  {enableCmd}\n  {disableCmd}",
  "onboarding.hooks.configured.title": "触发事件已配置",

  // ---- Mode select hints ----
  "configure.mode.local.hint.reachable": "网关可达（{url}）",
  "configure.mode.local.hint.unreachable": "未检测到网关（{url}）",
  "configure.mode.remote.hint.empty": "尚未配置远程网关 URL",
  "configure.mode.remote.hint.reachable": "网关可达（{url}）",
  "configure.mode.remote.hint.unreachable": "已配置但无法连接（{url}）",

  // ---- Configure section labels ----
  "configure.section.workspace.label": "工作区",
  "configure.section.workspace.hint": "设置工作区 + 会话目录",
  "configure.section.model.label": "模型",
  "configure.section.model.hint": "选择提供商 + 配置凭据",
  "configure.section.web.label": "Web 工具",
  "configure.section.web.hint": "配置 Brave 搜索 + 抓取",
  "configure.section.gateway.label": "网关",
  "configure.section.gateway.hint": "端口、绑定、认证、Tailscale",
  "configure.section.daemon.label": "后台服务",
  "configure.section.daemon.hint": "安装/管理后台服务",
  "configure.section.channels.label": "渠道",
  "configure.section.channels.hint": "关联 WhatsApp/Telegram 等并设置默认值",
  "configure.section.skills.label": "技能",
  "configure.section.skills.hint": "安装/启用工作区技能",
  "configure.section.health.label": "健康检查",
  "configure.section.health.hint": "运行网关 + 渠道检查",

  // ---- Onboard summary labels ----
  "onboarding.summary.workspace": "工作区",
  "onboarding.summary.model": "模型",
  "onboarding.summary.gateway.mode": "网关模式",
  "onboarding.summary.gateway.port": "网关端口",
  "onboarding.summary.gateway.bind": "网关绑定",
  "onboarding.summary.gateway.remote.url": "远程网关 URL",
  "onboarding.summary.skills.nodeManager": "技能Node管理器",

  // ---- Configure wizard - Health check help ----
  "configure.health_check.note_title": "健康检查帮助",
  "configure.health_check.docs_link": "文档：",

  // ---- Configure wizard - Control UI ----
  "configure.control_ui.note_title": "控制界面",
  "configure.control_ui.web_ui": "Web UI：",
  "configure.control_ui.web_ui_token": "Web UI（带令牌）：",
  "configure.control_ui.gateway_ws": "网关 WS：",
  "configure.control_ui.docs_link": "文档：https://docs.openclaw.ai/web/control-ui",

  // ---- Model/Auth provider configuration ----
  "configure.model.auth_provider": "模型/认证提供商",
  "configure.model.auth_method": "认证方式",
  "configure.model.choice_title": "模型/认证选择",
  "configure.model.no_auth_methods": "该提供商没有可用的认证方式。",
  // ---- Add provider（自定义厂商新增/合并流程）----
  "configure.model.add_provider.option": "➕ 新增提供商",
  "configure.model.add_provider.option_hint": "注册新厂商 / 认证方式",
  "configure.model.add_provider.title": "新增提供商",
  "configure.model.add_provider.intro":
    "新增一个提供商。这会写入本地认证注册表（~/.openclaw/auth-registry.json）。\n之后你也可以直接编辑该文件来添加更多认证方式或将其标记为不可用。",
  "configure.model.add_provider.base_url": "API Base URL",
  "configure.model.add_provider.base_url_invalid":
    "请输入有效的 URL（例如 https://api.example.com/v1）",
  "configure.model.add_provider.cancelled": "输入为空，已取消。",
  "configure.model.add_provider.existing":
    "发现已有提供商「{{name}}」（{{id}}）使用相同的 Base URL，已复用而非重复创建。",
  "configure.model.add_provider.reuse_hint": "提供商「{{id}}」已配置。请从上方列表中选择它以继续。",
  "configure.model.add_provider.name": "提供商名称（可选，默认取自 URL）",
  "configure.model.add_provider.invalid_id":
    "无效的提供商 ID（请使用字母/数字/连字符）：「{{id}}」",
  "configure.model.add_provider.website": "提供商官网（可选）",
  "configure.model.add_provider.method_name": "认证方式名称（例如 API Key）",
  "configure.model.add_provider.method_type": "认证方式类型",
  "configure.model.add_provider.exists": "认证方式「{{id}}」已存在于注册表中。",
  "configure.model.add_provider.done": "已将「{{id}}」添加到认证注册表。",
  "configure.model.add_provider.api_key": "API 密钥（如不需要可留空）",
  "configure.model.api_key": "API 密钥",
  "configure.model.api_key_prompt": "输入 API 密钥",
  "configure.model.configured": "模型配置完成",
  "configure.model.kept_existing": "默认模型已保留（{model}）",
  "configure.model.default_set": "默认模型已设为 {model}",
  "configure.model.default_set_agent": "默认模型已设为 {model}（代理 {agentId}）",
  "configure.model.multiselect": "模型多选",
  "configure.model.items_selected": "{count} 项已选择",
  "configure.model.use_existing_key": "使用现有 {envLabel}（{source}，{preview}）？",
  "configure.model.use_saved_key": "已保存 {provider} 的密钥（{preview}）。使用它还是输入新的？",
  "configure.back": "返回",
  "configure.skip_for_now": "暂不配置",

  // ---- Provider auth labels/prompts ----
  "configure.provider.kimi_api_key_ai": "Kimi API 密钥（.ai）",
  "configure.provider.kimi_api_key_cn": "Kimi API 密钥（.cn）",
  "configure.provider.kimi_code_api_key": "Kimi Code API 密钥（订阅）",
  "configure.provider.moonshot_api_key.prompt": "输入 Moonshot API 密钥",
  "configure.provider.moonshot_api_key_cn.prompt": "输入 Moonshot API 密钥（.cn）",
  "configure.provider.kimi_code_api_key.prompt": "输入 Kimi Coding API 密钥",
  "configure.provider.kimi_code.title": "Kimi Coding",
  "configure.provider.kimi_code.note":
    "Kimi Coding 使用独立端点和 API 密钥。\n获取 API 密钥：https://www.kimi.com/code/en",

  // ---- Provider auth group hints (auth-choice-options.ts) ----
  "configure.provider.openai.hint": "Codex OAuth + API 密钥",
  "configure.provider.anthropic.hint": "设置令牌 + API 密钥",
  "configure.provider.chutes.hint": "OAuth 授权",
  "configure.provider.vllm.hint": "本地/自托管 OpenAI 兼容",
  "configure.provider.minimax.hint": "M2.5（推荐）",
  "configure.provider.moonshot.hint": "Kimi K2.5 + Kimi 编程",
  "configure.provider.google.hint": "Gemini API 密钥 + OAuth",
  "configure.provider.xai.hint": "API 密钥",
  "configure.provider.mistral.hint": "API 密钥",
  "configure.provider.volcengine.hint": "API 密钥",
  "configure.provider.byteplus.hint": "API 密钥",
  "configure.provider.openrouter.hint": "API 密钥",
  "configure.provider.kilocode.hint": "API 密钥（兼容 OpenRouter）",
  "configure.provider.qwen.hint": "编程模型（推荐）",
  "configure.provider.zai.hint": "GLM 编程计划 / 全球 / 国内",
  "configure.provider.qianfan.hint": "API 密钥",
  "configure.provider.deepseek.hint": "API 密钥（deepseek-chat / deepseek-reasoner）",
  "configure.provider.copilot.hint": "GitHub + 本地代理",
  "configure.provider.vercel_ai_gateway.hint": "API 密钥",
  "configure.provider.opencode_zen.hint": "API 密钥",
  "configure.provider.xiaomi.hint": "API 密钥",
  "configure.provider.synthetic.hint": "兼容 Anthropic（多模型）",
  "configure.provider.together.hint": "API 密钥",
  "configure.provider.huggingface.hint": "推理 API（HF 令牌）",
  "configure.provider.venice.hint": "隐私优先（无审查模型）",
  "configure.provider.litellm.hint": "统一 LLM 网关（100+ 提供商）",
  "configure.provider.cloudflare_ai_gateway.hint": "账户 ID + 网关 ID + API 密钥",
  "configure.provider.custom.hint": "任意 OpenAI 或 Anthropic 兼容端点",

  // ---- Provider auth promptMessages ----
  "configure.provider.vercel_ai_gateway.prompt": "输入 Vercel AI Gateway API 密钥",
  "configure.provider.deepseek.prompt": "输入 DeepSeek API 密钥",
  "configure.provider.xiaomi.prompt": "输入小米 API 密钥",
  "configure.provider.mistral.prompt": "输入 Mistral API 密钥",
  "configure.provider.venice.prompt": "输入 Venice AI API 密钥",
  "configure.provider.opencode_zen.prompt": "输入 OpenCode Zen API 密钥",
  "configure.provider.together.prompt": "输入 Together AI API 密钥",
  "configure.provider.qianfan.prompt": "输入千帆 API 密钥",
  "configure.provider.kilocode.prompt": "输入 Kilo Gateway API 密钥",
  "configure.provider.synthetic.prompt": "输入合成 API 密钥",
  "configure.provider.litellm.prompt": "输入 LiteLLM API 密钥",
  "configure.provider.cloudflare_ai_gateway.prompt": "输入 Cloudflare AI Gateway API 密钥",
  "configure.provider.gemini.prompt": "输入 Gemini API 密钥",
  "configure.provider.zai.prompt": "输入 Z.AI API 密钥",

  // ---- Provider auth noteTitles ----
  "configure.provider.deepseek.title": "DeepSeek",
  "configure.provider.venice.title": "Venice AI",
  "configure.provider.opencode_zen.title": "OpenCode Zen",
  "configure.provider.together.title": "Together AI",
  "configure.provider.qianfan.title": "千帆",
  "configure.provider.litellm.title": "LiteLLM",
  "configure.provider.cloudflare_ai_gateway.title": "Cloudflare AI Gateway",

  // ---- Provider auth noteMessages ----
  "configure.provider.deepseek.note":
    "DeepSeek API 提供 deepseek-chat（V3.2）和 deepseek-reasoner（思考模式）。\n获取 API 密钥：https://platform.deepseek.com\n定价说明：https://api-docs.deepseek.com/zh-cn/quick_start/pricing",
  "configure.provider.venice.note":
    "Venice AI 提供隐私优先的推理服务，支持无审查模型。\n获取 API 密钥：https://venice.ai/settings/api\n支持「私有」（完全私密）和「匿名」（代理）模式。",
  "configure.provider.opencode_zen.note":
    "OpenCode Zen 提供对 Claude、GPT、Gemini 等模型的访问。\n获取 API 密钥：https://opencode.ai/auth\nOpenCode Zen 按请求计费。详情请查看 OpenCode 控制台。",
  "configure.provider.together.note":
    "Together AI 提供对 Llama、DeepSeek、Qwen 等领先开源模型的访问。\n获取 API 密钥：https://api.together.xyz/settings/api-keys",
  "configure.provider.qianfan.note":
    "获取 API 密钥：https://console.bce.baidu.com/qianfan/ais/console/apiKey\nAPI 密钥格式：bce-v3/ALTAK-...",
  "configure.provider.litellm.note":
    "LiteLLM 提供统一 API 接入 100+ LLM 提供商。\n从你的 LiteLLM 代理或 https://litellm.ai 获取 API 密钥。\n默认代理运行在 http://localhost:4000",

  // ---- Cloudflare AI Gateway prompts ----
  "configure.provider.cloudflare_account_id.prompt": "输入 Cloudflare 账户 ID",
  "configure.provider.cloudflare_account_id.required": "账户 ID 是必填项",
  "configure.provider.cloudflare_gateway_id.prompt": "输入 Cloudflare AI 网关 ID",
  "configure.provider.cloudflare_gateway_id.required": "网关 ID 是必填项",

  // ---- Configure wizard misc ----
  "configure.gateway.mode_set_local": "网关模式已设为 local。",
  "configure.remote.configured": "远程网关配置完成。",
  "configure.no_changes_selected": "未选择任何修改。",

  // ---- Config update messages ----
  "configure.config.overwrite": "配置覆盖",
  "configure.config.updated": "已更新 {path}",
  "configure.complete": "配置完成",
  "configure.complete.outro": "配置完成。",
  "config.io.overwrite":
    "配置覆盖：{path}（sha256 {previousHash} -> {nextHash}，backup={backup}{changeSummary}）",
  "config.logging.updated": "已更新 {path}{suffix}",

  // ---- Gateway status ----
  "gateway.status.reachable": "网关：可连接",
  "gateway.status.not_detected": "网关：未检测到",

  // ---- Clack prompt internals ----
  "clack.no_matches": "未找到匹配项",
  "clack.search": "搜索：",

  // ---- Provider verify (厂商模型验证 / 动态取模型) ----
  "provider_verify.title": "提供商验证",
  "provider_verify.verifying": "正在验证 {provider}…",
  "provider_verify.ok": "验证通过。",
  "provider_verify.failed": "验证失败（{detail}）。",
  "provider_verify.missing_inputs": "无法验证 {provider}：缺少 baseUrl 或 apiKey（未写入配置）。",
  "provider_verify.required": "必填",
  "provider_verify.enter_api_key": "输入 API key",
  "provider_verify.auth_bad_key": "baseUrl 正确但 apiKey 无效（HTTP {status}）。",
  "provider_verify.auth_reenter": "重新输入 API key",
  "provider_verify.auth_keep": "保持现状（标记 suspect）",
  "provider_verify.network_timeout": "网络/超时",
  "provider_verify.baseurl_severe":
    "baseUrl 出现严重错误（HTTP {status}）：{detail}。\n这通常意味着配置的 baseUrl（当前：{baseUrl}）已过时或厂商更换了网关 —— 请重新核实当前厂商最新的 API 端点，而不是沿用历史硬编码值。",
  "provider_verify.baseurl_failed": "baseUrl 验证失败（HTTP {status}）：{detail}",
  "provider_verify.baseurl_edit": "重新核实并修改 baseUrl",
  "provider_verify.current": "当前：{baseUrl}",
  "provider_verify.baseurl_retry": "重新验证（保持当前 baseUrl）",
  "provider_verify.baseurl_skip": "跳过（标记 suspect，稍后再调）",
  "provider_verify.baseurl_prompt": "baseUrl（OpenAI 兼容端点，含 /v1；请填核实后的最新地址）",
  "provider_verify.model_mismatch":
    '当前默认模型 "{current}" 不在 {provider} 返回的真实列表里（可能模型名已变更 / 网关切换）。',
  "provider_verify.model_pick": "从真实模型里选一个",
  "provider_verify.model_count": "共 {count} 个",
  "provider_verify.model_keep": "保持现状",
  "provider_verify.model_select": "选择默认模型",
  "provider_verify.model_changed": "默认模型已改为 {model}",
  "provider_verify.default_model": "默认模型",
};

/**
 * Return translated string for key when locale is zh-CN, otherwise fallbackEn.
 * params are used to replace {name} placeholders in the string.
 */
export function getText(key: string, fallbackEn: string, params?: Record<string, string>): string {
  const locale = resolveCliLocale();
  if (locale === "en") {
    return interpolate(fallbackEn, params);
  }
  const value = ZH_CN[key];
  if (typeof value === "string") {
    return interpolate(value, params);
  }
  return interpolate(fallbackEn, params);
}
