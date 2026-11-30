#!/usr/bin/env node
/**
 * release-lane.mjs — 统一发布构建通道（官方版 / 自己的中文化版）
 *
 * 两条 lane 只差「分支 + 版本号后缀 + 产物名前缀」，其余全部共用：
 *   cn        → 分支 lzyyj            → openclaw-cn-<ver>-cn.N.tgz
 *   official  → 分支 upstream-official → openclaw-<ver>.tgz
 *
 * 用法:
 *   node scripts/release-lane.mjs --lane cn --dry-run
 *   node scripts/release-lane.mjs --lane cn
 *   node scripts/release-lane.mjs --lane official --out ../releases
 *
 * 参数:
 *   --lane <cn|official>   必填
 *   --version <v>          覆盖版本号（默认 pkg.version，cn lane 追加 -cn.1）
 *   --out <dir>            产物目录（默认 <repo>/releases/<lane>-<version>）
 *   --skip-install         跳过依赖安装（node_modules 已就绪时）
 *   --skip-build           跳过构建（直接用现有 dist，仅用于重打包）
 *   --allow-dirty          允许工作区有未提交改动（默认拒绝）
 *   --dry-run              只做校验和打印，不执行构建/打包
 *   --json                 机器可读输出（CI 用）
 */

import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const LANES = {
  cn: { branch: "lzyyj", versionSuffix: "-cn.1", artifactPrefix: "openclaw-cn", label: "中文化版" },
  official: {
    branch: "upstream-official",
    versionSuffix: "",
    artifactPrefix: "openclaw",
    label: "官方版（零补丁）",
  },
};

/** 允许存在的未跟踪文件（构建缓存/本地杂物，不算脏） */
const DIRTY_IGNORE = [/^dist\.bak\//, /^docs\/qoder-tasks\//, /^sync-global\.bat$/, /^releases\//];

function fail(msg) {
  console.error(`❌ ${msg}`);
  process.exit(1);
}

function parseArgs(argv) {
  const out = {
    lane: "",
    version: "",
    outDir: "",
    skipInstall: false,
    skipBuild: false,
    allowDirty: false,
    dryRun: false,
    json: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    switch (a) {
      case "--lane":
        out.lane = argv[++i] ?? "";
        break;
      case "--version":
        out.version = argv[++i] ?? "";
        break;
      case "--out":
        out.outDir = argv[++i] ?? "";
        break;
      case "--skip-install":
        out.skipInstall = true;
        break;
      case "--skip-build":
        out.skipBuild = true;
        break;
      case "--allow-dirty":
        out.allowDirty = true;
        break;
      case "--dry-run":
        out.dryRun = true;
        break;
      case "--json":
        out.json = true;
        break;
      case "-h":
      case "--help":
        console.log(fs.readFileSync(new URL(import.meta.url), "utf8").split("*/")[0]);
        process.exit(0);
      default:
        fail(`未知参数: ${a}`);
    }
  }
  return out;
}

/** Windows 上 node 的 PATH 里常常没有 git，做一次显式解析 */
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
  fail("找不到 git 可执行文件（可用 GIT_BIN 环境变量指定）");
}

const GIT = resolveGit();

function git(repo, args) {
  const r = spawnSync(GIT, ["-C", repo, ...args], { encoding: "utf8" });
  if (r.status !== 0) fail(`git ${args.join(" ")} 失败: ${(r.stderr || r.stdout || "").trim()}`);
  return (r.stdout || "").trim();
}

function run(cmd, args, opts = {}) {
  // Windows 上只有裸命令名（npm / pnpm）才需要 shell；带路径的可执行文件套 shell 会被空格截断。
  const useShell = process.platform === "win32" && !/[\\/]/.test(cmd);
  const r = spawnSync(cmd, args, {
    stdio: "inherit",
    shell: useShell,
    ...opts,
  });
  if (r.status !== 0) fail(`命令失败 (${r.status}): ${cmd} ${args.join(" ")}`);
  return r;
}

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function sizeMb(bytes) {
  return (bytes / 1024 / 1024).toFixed(2) + " MB";
}

const args = parseArgs(process.argv.slice(2));
if (!args.lane) fail("必须指定 --lane cn|official");
const lane = LANES[args.lane];
if (!lane) fail(`未知 lane: ${args.lane}（可选: ${Object.keys(LANES).join(" / ")}）`);

const repo = git(process.cwd(), ["rev-parse", "--show-toplevel"]);
const branch = git(repo, ["rev-parse", "--abbrev-ref", "HEAD"]);
const commit = git(repo, ["rev-parse", "HEAD"]);
const commitShort = commit.slice(0, 11);

// —— 校验 1: 分支必须匹配 lane ——
if (branch !== lane.branch) {
  fail(
    `lane=${args.lane} 必须在分支 ${lane.branch} 上运行，当前是 ${branch}\n   → git -C "${repo}" checkout ${lane.branch}`,
  );
}

// —— 校验 2: 工作区必须干净 ——
const dirtyRaw = git(repo, ["status", "--porcelain"])
  .split("\n")
  .map((s) => s.trim())
  .filter(Boolean)
  .filter((line) => {
    const p = line.replace(/^\?\?\s+|^[A-Z!?]{1,2}\s+/, "").replace(/\\/g, "/");
    return !DIRTY_IGNORE.some((re) => re.test(p));
  });
if (dirtyRaw.length && !args.allowDirty) {
  fail(`工作区有未提交改动，拒绝出包（加 --allow-dirty 可强制）:\n   ` + dirtyRaw.join("\n   "));
}

// —— 版本号 ——
const pkgPath = path.join(repo, "package.json");
const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
const version = args.version || `${pkg.version}${lane.versionSuffix}`;
const artifactName = `${lane.artifactPrefix}-${version}.tgz`;
const outDir = path.resolve(repo, args.outDir || path.join("releases", `${args.lane}-${version}`));

const plan = {
  lane: args.lane,
  label: lane.label,
  branch,
  commit,
  baseVersion: pkg.version,
  version,
  artifact: artifactName,
  outDir,
  generatedAt: new Date().toISOString(),
};

if (args.json) console.log(JSON.stringify({ phase: "plan", ...plan }));
else {
  console.log("══════════════════════════════════════════════");
  console.log(` lane      : ${args.lane}  (${lane.label})`);
  console.log(` branch    : ${branch} @ ${commitShort}`);
  console.log(` version   : ${version}  (base ${pkg.version})`);
  console.log(` artifact  : ${artifactName}`);
  console.log(` out       : ${outDir}`);
  console.log("══════════════════════════════════════════════");
}

if (args.dryRun) {
  console.log("🔍 dry-run：校验通过，未执行构建。");
  process.exit(0);
}

// —— 依赖 ——
if (!args.skipInstall) {
  const hasModules = fs.existsSync(path.join(repo, "node_modules"));
  if (!hasModules) {
    console.log("📦 node_modules 缺失，执行 pnpm install --frozen-lockfile …");
    run("pnpm", ["install", "--frozen-lockfile"]);
  } else {
    console.log("📦 node_modules 已就绪，跳过安装（--skip-install 可显式跳过）");
  }
}

// —— 构建 ——
if (!args.skipBuild) {
  console.log("🔨 构建中（铁律：只跑 pnpm build，绝不裸跑 tsdown）…");
  const t0 = Date.now();
  run("npm", ["run", "build"]);
  console.log(`✅ 构建完成，用时 ${((Date.now() - t0) / 1000).toFixed(0)}s`);

  // 铁律守卫：dist/control-ui 必须还在，否则产物是残的
  const uiIndex = path.join(repo, "dist", "control-ui", "index.html");
  if (!fs.existsSync(uiIndex)) {
    fail(`构建后缺少 ${uiIndex} —— tsdown 默认 clean 把 UI 产物删了，产物不可发布。`);
  }
}

// —— 打包 ——
// 不能直接 npm pack：本仓 @openclaw/ai 是 workspace:* 依赖，prepack 会主动拒绝
// （"plain root packing cannot safely resolve @openclaw/ai from workspace:*"）。
// 官方给的自包含出包路径就是 package-openclaw-for-docker.mjs。
fs.mkdirSync(outDir, { recursive: true });
console.log("📦 packaging（scripts/package-openclaw-for-docker.mjs）…");
// Windows 上家目录常是 junction（本机 C:\Users\lzyyj → D:\Users\lzyyj），
// 官方脚本打完包会把 tgz 解到 os.tmpdir() 里校验文件模式；node-tar 拒绝穿过 symlink，
// 报 "Cannot extract through symlink \\?\C:\Users\<user>: too many symbolic link levels" 并 exit=1。
// 把子进程临时目录指到仓库内真实路径（tmp/ 已在 .gitignore）绕开 junction。
const packTmpDir = path.join(repo, "tmp", "release-pack");
fs.mkdirSync(packTmpDir, { recursive: true });
run(
  process.execPath,
  [
    "scripts/package-openclaw-for-docker.mjs",
    "--allow-unreleased-changelog",
    "--output-dir",
    outDir,
    "--output-name",
    artifactName,
    "--skip-build",
  ],
  { env: { ...process.env, TMPDIR: packTmpDir, TEMP: packTmpDir, TMP: packTmpDir } },
);

const produced = fs
  .readdirSync(outDir)
  .filter((x) => x.endsWith(".tgz"))
  .sort()
  .pop();
if (!produced) fail(`打包未产出 tgz（目录 ${outDir}）`);
const packedFile = path.join(outDir, produced);

// 统一改名成 lane 约定名
const finalPath = path.join(outDir, artifactName);
if (path.basename(packedFile) !== artifactName) fs.renameSync(packedFile, finalPath);

const stat = fs.statSync(finalPath);
const digest = sha256(finalPath);

const manifest = {
  ...plan,
  artifact: artifactName,
  bytes: stat.size,
  sha256: digest,
  builtBy: `${process.platform}-${process.arch}`,
  node: process.version,
  gitDirty: false,
};
fs.writeFileSync(
  path.join(outDir, "MANIFEST.json"),
  JSON.stringify(manifest, null, 2) + "\n",
  "utf8",
);
fs.writeFileSync(path.join(outDir, "SHA256SUMS"), `${digest}  ${artifactName}\n`, "utf8");

console.log("");
console.log("✅ 出包完成");
console.log(`   ${finalPath}`);
console.log(`   ${sizeMb(stat.size)}  sha256=${digest.slice(0, 16)}…`);
console.log(`   MANIFEST.json + SHA256SUMS 已写入 ${outDir}`);
if (args.json) console.log(JSON.stringify({ phase: "done", ...manifest }));
