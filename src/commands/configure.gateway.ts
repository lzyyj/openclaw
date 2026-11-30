import { parseIpAddressOrCidr } from "@openclaw/net-policy/ip";
import { validateDottedDecimalIPv4Input } from "@openclaw/net-policy/ipv4";
import {
  normalizeOptionalString,
  readStringValue,
} from "@openclaw/normalization-core/string-coerce";
import { normalizeStringEntries } from "@openclaw/normalization-core/string-normalization";
import { note } from "../../packages/terminal-core/src/note.js";
import { resolveGatewayPort } from "../config/config.js";
import type { GatewayAuthConfig, GatewayTrustedProxyConfig } from "../config/types.gateway.js";
import type { OpenClawConfig } from "../config/types.openclaw.js";
import { isValidEnvSecretRefId, type SecretInput } from "../config/types.secrets.js";
import {
  maybeAddTailnetOriginToControlUiAllowedOrigins,
  validateGatewayPortInput,
  TAILSCALE_DOCS_LINES,
  TAILSCALE_EXPOSURE_OPTIONS,
  TAILSCALE_MISSING_BIN_NOTE_LINES,
} from "../gateway/gateway-config-prompts.shared.js";
import { isLoopbackAddress, isTrustedProxyAddress } from "../gateway/net.js";
import { findTailscaleBinary } from "../infra/tailscale.js";
import { parseTcpPort } from "../infra/tcp-port.js";
import { createGatewayEnvSecretRef } from "../secrets/ref-contract.js";
import { t } from "../wizard/i18n/index.js";
import { configurePrompts as prompts } from "./configure.prompts.js";
import {
  normalizeGatewayTokenInput,
  randomToken,
  validateGatewayPasswordInput,
} from "./onboard-helpers.js";

type GatewayAuthChoice = "token" | "password" | "trusted-proxy";
type GatewayTokenInputMode = "plaintext" | "ref";

export async function promptGatewayConfig(cfg: OpenClawConfig): Promise<{
  config: OpenClawConfig;
  port: number;
}> {
  const portRaw = await prompts.text({
    message: t("wizard.gateway.port"),
    initialValue: String(resolveGatewayPort(cfg)),
    validate: validateGatewayPortInput,
  });
  const port = parseTcpPort(portRaw) ?? resolveGatewayPort(cfg);

  let bind = await prompts.select({
    message: t("configure.gateway.bindMode"),
    options: [
      {
        value: "loopback",
        label: t("configure.gateway.loopbackLabel"),
        hint: t("configure.gateway.loopbackHint"),
      },
      {
        value: "tailnet",
        label: t("wizard.gateway.bindTailnet"),
        hint: t("configure.gateway.tailnetHint"),
      },
      {
        value: "auto",
        label: t("wizard.gateway.bindAuto"),
        hint: t("configure.gateway.bindAutoHint"),
      },
      {
        value: "lan",
        label: t("configure.gateway.lanLabel"),
        hint: t("configure.gateway.lanHint"),
      },
      {
        value: "custom",
        label: t("wizard.gateway.bindCustom"),
        hint: t("wizard.gateway.bindCustomHint"),
      },
    ],
  });

  let customBindHost: string | undefined;
  if (bind === "custom") {
    const input = await prompts.text({
      message: t("wizard.gateway.bindCustomIp"),
      placeholder: "192.168.1.100",
      validate: validateDottedDecimalIPv4Input,
    });
    customBindHost = readStringValue(input);
  }

  let authMode = await prompts.select<GatewayAuthChoice>({
    message: t("configure.gateway.accessProtection"),
    options: [
      { value: "token", label: "Token (recommended)", hint: "Recommended default" },
      { value: "password", label: "Password" },
      {
        value: "trusted-proxy",
        label: t("configure.gateway.trustedProxyLabel"),
        hint: t("configure.gateway.trustedProxyHint"),
      },
    ],
    initialValue: "token",
  });

  let tailscaleMode = await prompts.select({
    message: t("wizard.gateway.tailscaleExposure"),
    options: [...TAILSCALE_EXPOSURE_OPTIONS],
  });

  // Persist the path so getTailnetHostname can reuse it for origin injection.
  let tailscaleBin: string | null = null;
  if (tailscaleMode !== "off") {
    tailscaleBin = await findTailscaleBinary();
    if (!tailscaleBin) {
      note(TAILSCALE_MISSING_BIN_NOTE_LINES.join("\n"), t("wizard.gatewayTailscale.warningTitle"));
    }
    note(TAILSCALE_DOCS_LINES.join("\n"), "Tailscale");
  }

  // Disable incompatible exposure before it rewrites the selected auth or bind.
  // Same-host proxies still require explicit loopback trust and consent.
  if (authMode === "trusted-proxy" && tailscaleMode !== "off") {
    note(t("configure.gateway.trustedProxyTailscaleConflict"), "Note");
    tailscaleMode = "off";
  }

  if (tailscaleMode !== "off" && bind !== "loopback") {
    note(t("configure.gateway.tailscaleBindAdjusted"), "Note");
    bind = "loopback";
  }

  if (tailscaleMode === "funnel" && authMode !== "password") {
    note(t("configure.gateway.tailscaleFunnelNeedsPassword"), "Note");
    authMode = "password";
  }

  let gatewayToken: SecretInput | undefined;
  let gatewayPassword: string | undefined;
  let trustedProxyConfig: GatewayTrustedProxyConfig | undefined;
  let trustedProxies: string[] | undefined;
  let next = cfg;

  if (authMode === "token") {
    const tokenInputMode = await prompts.select<GatewayTokenInputMode>({
      message: t("configure.gateway.tokenSource"),
      options: [
        {
          value: "plaintext",
          label: t("configure.gateway.tokenPlaintext"),
          hint: t("wizard.gateway.plaintextTokenHint"),
        },
        {
          value: "ref",
          label: t("wizard.gateway.refLabel"),
          hint: t("configure.gateway.refHint"),
        },
      ],
      initialValue: "plaintext",
    });
    if (tokenInputMode === "ref") {
      const envVar = await prompts.text({
        message: t("configure.gateway.tokenEnvVar"),
        initialValue: "OPENCLAW_GATEWAY_TOKEN",
        placeholder: "OPENCLAW_GATEWAY_TOKEN",
        validate: (value) => {
          const candidate = normalizeOptionalString(value) ?? "";
          if (!isValidEnvSecretRefId(candidate)) {
            return "Use an env var name like OPENCLAW_GATEWAY_TOKEN.";
          }
          const resolved = process.env[candidate]?.trim();
          if (!resolved) {
            return `Environment variable "${candidate}" is missing or empty in this session.`;
          }
          return undefined;
        },
      });
      const envVarName = normalizeOptionalString(envVar) ?? "";
      gatewayToken = createGatewayEnvSecretRef(cfg, envVarName);
      note(`Validated ${envVarName}. OpenClaw will store a token SecretRef.`, "Gateway token");
    } else {
      const tokenInput = await prompts.password({
        message: t("configure.gateway.tokenPrompt"),
      });
      gatewayToken = normalizeGatewayTokenInput(tokenInput) || randomToken();
    }
  }

  if (authMode === "password") {
    const passwordInput = await prompts.password({
      message: t("wizard.gateway.passwordPrompt"),
      validate: validateGatewayPasswordInput,
    });
    gatewayPassword = normalizeOptionalString(passwordInput) ?? "";
  }

  if (authMode === "trusted-proxy") {
    note(
      [
        t("configure.gateway.trustedProxyNote1"),
        t("configure.gateway.trustedProxyNote2"),
        t("configure.gateway.trustedProxyNote3"),
        "",
        t("configure.gateway.trustedProxyNote4"),
        t("configure.gateway.trustedProxyDocs"),
      ].join("\n"),
      "Trusted Proxy Auth",
    );

    const userHeader = await prompts.text({
      message: t("configure.gateway.identityHeader"),
      placeholder: "x-forwarded-user",
      initialValue: "x-forwarded-user",
      validate: (value) => (value?.trim() ? undefined : "User header is required"),
    });

    const requiredHeadersRaw = await prompts.text({
      message: t("configure.gateway.requiredHeaders"),
      placeholder: "x-forwarded-proto,x-forwarded-host",
    });
    const requiredHeaders = requiredHeadersRaw
      ? normalizeStringEntries(requiredHeadersRaw.split(","))
      : [];

    const allowUsersRaw = await prompts.text({
      message: t("configure.gateway.allowedUsers"),
      placeholder: "nick@example.com,admin@company.com",
    });
    const allowUsers = allowUsersRaw ? normalizeStringEntries(allowUsersRaw.split(",")) : [];

    const trustedProxiesRaw = await prompts.text({
      message: t("configure.gateway.trustedProxyIps"),
      placeholder: "10.0.1.10,192.168.1.5",
      validate: (value) =>
        (value ?? "").split(",").every((address) => parseIpAddressOrCidr(address))
          ? undefined
          : "Enter comma-separated IPv4 or IPv6 addresses or CIDR ranges (e.g. 10.0.0.1, ::1, 10.0.0.0/24); no empty entries.",
    });
    trustedProxies = normalizeStringEntries(trustedProxiesRaw.split(","));

    const existingProxy =
      cfg.gateway?.auth?.mode === "trusted-proxy" ? cfg.gateway.auth.trustedProxy : undefined;
    let allowLoopback = existingProxy?.allowLoopback;
    // The base covers subnets within loopback; representative peers cover ranges containing it.
    // Use runtime matching too, including its mapped IPv4 and exact IPv6 zone semantics.
    if (
      trustedProxies.some((address) => {
        const base = parseIpAddressOrCidr(address)?.[0].toString();
        return [base, "127.0.0.1", "::1"].some(
          (peer) => isLoopbackAddress(peer) && isTrustedProxyAddress(peer, [address]),
        );
      })
    ) {
      const title = t("wizard.gateway.trustedProxyLoopbackTitle");
      note(t("wizard.gateway.trustedProxyLoopbackWarning"), title);
      allowLoopback =
        (await prompts.confirm({
          message: t("wizard.gateway.trustedProxyAllowLoopback"),
          initialValue: allowLoopback === true,
        })) || undefined;
      if (!allowLoopback) {
        note(t("wizard.gateway.trustedProxyLoopbackRefused"), title);
      }
    }

    trustedProxyConfig = {
      // Retain unprompted policy, including device enrollment, on same-mode reruns.
      ...existingProxy,
      userHeader: normalizeOptionalString(userHeader) ?? "",
      requiredHeaders: requiredHeaders.length > 0 ? requiredHeaders : undefined,
      allowUsers: allowUsers.length > 0 ? allowUsers : undefined,
      allowLoopback,
    };
  }

  const authConfig: GatewayAuthConfig = { ...next.gateway?.auth, mode: authMode };
  delete authConfig.token;
  delete authConfig.password;
  delete authConfig.trustedProxy;
  if (authMode === "token") {
    authConfig.token = gatewayToken;
  } else if (authMode === "password" && gatewayPassword) {
    authConfig.password = gatewayPassword;
  } else if (authMode === "trusted-proxy") {
    authConfig.trustedProxy = trustedProxyConfig;
  }

  next = {
    ...next,
    gateway: {
      ...next.gateway,
      mode: "local",
      port,
      bind,
      auth: authConfig,
      ...(customBindHost && { customBindHost }),
      ...(trustedProxies && { trustedProxies }),
      tailscale: {
        ...next.gateway?.tailscale,
        mode: tailscaleMode,
      },
    },
  };

  next = await maybeAddTailnetOriginToControlUiAllowedOrigins({
    config: next,
    tailscaleMode,
    tailscaleBin,
  });

  return { config: next, port };
}
