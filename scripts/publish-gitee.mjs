#!/usr/bin/env node
/**
 * publish-gitee.mjs — 把 release-lane 产出的 tgz 发布到 gitee release
 *
 * Token 来源（按优先级）:
 *   1. 环境变量 GITEE_TOKEN
 *   2. git credential fill（host=gitee.com）—— Windows 凭据管理器里的私人令牌
 * Token 只在内存里用，不落盘、不打印。
 *
 * 用法:
 *   node scripts/publish-gitee.mjs \
 *     --dir releases/cn-2026.10.3-cn.1 \
 *     --repo lzyyj/openclaw-cn \
 *     --tag v2026.10.3-cn.1 \
 *     --notes-file releases/cn-2026.10.3-cn.1/NOTES.md \
 *     [--dry-run] [--prerelease]
 *
 * Gitee 免费版单个附件上限 100 MB（实测超限报「文件大小已超出限制：100 MB」）。
 * 因此支持:
 *   --skip-main        不上传 MANIFEST.json 里的主产物
 *   --attach <文件>     额外上传一个附件（可重复，例如 .tar.xz 压缩包）
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const API = "https://gitee.com/api/v5";

function fail(msg) {
  console.error(`❌ ${msg}`);
  process.exit(1);
}

function parseArgs(argv) {
  const o = {
    dir: "",
    repo: "",
    tag: "",
    notesFile: "",
    dryRun: false,
    prerelease: false,
    target: "",
    attach: [],
    skipMain: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dir") o.dir = argv[++i] ?? "";
    else if (a === "--repo") o.repo = argv[++i] ?? "";
    else if (a === "--tag") o.tag = argv[++i] ?? "";
    else if (a === "--notes-file") o.notesFile = argv[++i] ?? "";
    else if (a === "--target") o.target = argv[++i] ?? "";
    else if (a === "--attach") o.attach.push(argv[++i] ?? "");
    else if (a === "--skip-main") o.skipMain = true;
    else if (a === "--dry-run") o.dryRun = true;
    else if (a === "--prerelease") o.prerelease = true;
    else fail(`未知参数: ${a}`);
  }
  if (!o.dir || !o.repo || !o.tag) fail("--dir / --repo / --tag 都是必填");
  if (o.attach.some((p) => !p)) fail("--attach 需要文件路径");
  return o;
}

/** Gitee 免费版单个附件硬上限。 */
const GITEE_MAX_ATTACH_BYTES = 100 * 1024 * 1024;

function resolveGit() {
  if (process.env.GIT_BIN) return process.env.GIT_BIN;
  const probe = spawnSync("git", ["--version"], { encoding: "utf8" });
  if (probe.status === 0) return "git";
  const candidates = [
    "C:\\Program Files\\Git\\cmd\\git.exe",
    "C:\\Program Files\\Git\\bin\\git.exe",
    "/usr/bin/git",
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return "git";
}

function readToken() {
  if (process.env.GITEE_TOKEN) return process.env.GITEE_TOKEN.trim();
  const r = spawnSync(resolveGit(), ["credential", "fill"], {
    input: "protocol=https\nhost=gitee.com\n\n",
    encoding: "utf8",
  });
  if (r.status === 0) {
    const m = /^password=(.+)$/m.exec(r.stdout || "");
    if (m) return m[1].trim();
  }
  fail("找不到 gitee token：设置 GITEE_TOKEN 环境变量，或先在凭据管理器登录 gitee。");
}

async function api(token, method, urlPath, body) {
  const sep = urlPath.includes("?") ? "&" : "?";
  const url = `${API}${urlPath}${sep}access_token=${encodeURIComponent(token)}`;
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* 非 JSON */
  }
  return { ok: res.ok, status: res.status, json, text };
}

const args = parseArgs(process.argv.slice(2));
const dir = path.resolve(args.dir);
const manifestPath = path.join(dir, "MANIFEST.json");
if (!fs.existsSync(manifestPath)) fail(`缺少 ${manifestPath}（先跑 release-lane.mjs）`);

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const tgz = path.join(dir, manifest.artifact);
if (!fs.existsSync(tgz)) fail(`缺少产物 ${tgz}`);

let notes = `构建自 \`${manifest.branch}\` @ \`${manifest.commit.slice(0, 11)}\`\n\n- 版本: ${manifest.version}\n- sha256: \`${manifest.sha256}\`\n`;
if (args.notesFile && fs.existsSync(args.notesFile)) {
  notes = fs.readFileSync(args.notesFile, "utf8") + "\n\n---\n\n" + notes;
}

console.log("══════════════════════════════════════════════");
console.log(` gitee repo : ${args.repo}`);
console.log(` tag        : ${args.tag}`);
console.log(` artifact   : ${manifest.artifact} (${(manifest.bytes / 1048576).toFixed(2)} MB)`);
console.log("══════════════════════════════════════════════");

if (args.dryRun) {
  console.log("🔍 dry-run：不做任何网络写入。");
  process.exit(0);
}

const token = readToken();

// 1) 查是否已有同名 tag 的 release
let release = null;
const existing = await api(
  token,
  "GET",
  `/repos/${args.repo}/releases/tags/${encodeURIComponent(args.tag)}`,
);
if (existing.ok && existing.json?.id) {
  release = existing.json;
  console.log(`ℹ️  已存在 release id=${release.id}，改为更新`);
} else if (existing.status && existing.status !== 404) {
  console.warn(`⚠️  查询 release 返回 ${existing.status}: ${String(existing.text).slice(0, 160)}`);
}

// 2) 创建或更新
if (!release) {
  const created = await api(token, "POST", `/repos/${args.repo}/releases`, {
    tag_name: args.tag,
    name: args.tag,
    body: notes,
    target_commitish: args.target || manifest.commit,
    prerelease: !!args.prerelease,
  });
  if (!created.ok)
    fail(`创建 release 失败 ${created.status}: ${String(created.text).slice(0, 300)}`);
  release = created.json;
  console.log(`✅ release 已创建 id=${release.id}`);
} else {
  const updated = await api(token, "PATCH", `/repos/${args.repo}/releases/${release.id}`, {
    tag_name: args.tag,
    name: args.tag,
    body: notes,
    prerelease: !!args.prerelease,
  });
  if (!updated.ok) console.warn(`⚠️  更新 release 失败 ${updated.status}（继续上传附件）`);
}

// 3) 上传附件
async function uploadFile(filePath, name, mime) {
  const buf = fs.readFileSync(filePath);
  const mb = buf.length / 1048576;
  if (buf.length > GITEE_MAX_ATTACH_BYTES) {
    console.warn(`⚠️  跳过 ${name}：${mb.toFixed(2)} MB 超过 Gitee 100 MB 上限`);
    return "";
  }
  const form = new FormData();
  form.append("file", new Blob([buf], { type: mime }), name);
  const url = `${API}/repos/${args.repo}/releases/${release.id}/attach_files?access_token=${encodeURIComponent(token)}`;
  const res = await fetch(url, { method: "POST", body: form });
  const text = await res.text();
  if (!res.ok) fail(`上传附件失败 ${res.status}: ${text.slice(0, 300)}`);
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* 非 JSON */
  }
  console.log(`✅ 已上传 ${name} (${mb.toFixed(2)} MB)`);
  return json?.browser_download_url || json?.url || "";
}

let dlUrl = "";
if (!args.skipMain) {
  dlUrl = await uploadFile(tgz, manifest.artifact, "application/gzip");
} else {
  console.log("ℹ️  --skip-main：跳过主产物上传");
}
for (const extra of args.attach) {
  const p = path.resolve(extra);
  if (!fs.existsSync(p)) fail(`--attach 文件不存在: ${p}`);
  const isXz = p.endsWith(".xz");
  const url = await uploadFile(
    p,
    path.basename(p),
    isXz ? "application/x-xz" : "application/octet-stream",
  );
  if (!dlUrl && url) dlUrl = url;
}

console.log("✅ 发布完成");
console.log(
  `   release : https://gitee.com/${args.repo}/releases/tag/${encodeURIComponent(args.tag)}`,
);
if (dlUrl) console.log(`   artifact: ${dlUrl}`);
