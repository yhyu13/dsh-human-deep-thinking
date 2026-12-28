# SCOUT-NOTES — 从 dsh-composer-ai 复制的最小样板

> 只读调研，日期 2026-12-22；来源 = `dsh-composer-ai` 源码 + 本机 DSH 安装 + 实测命令。行号均指当前工作区文件。
> 路径前缀：`C:/Git-repo-AI/6_Dev/DSH_Plugin/`。

## 0. 一页复制清单（全新纯客户端插件）

```text
dsh-human-deep-thinking/
  package.json            # name/main/exports/files/scripts/dsh.bundle.patch/dsh.client
  cordis.patch.yml        # 顶层数组 - insert: [{ id, name }]
  lib/index.js            # 空 Cordis host（只为让 Loader 发现 dsh.client bundle）
  lib/client.js           # 浏览器 IIFE，注册到 window.__ModuleLoader__
  scripts/install.mjs     # 改 NAME；写 desktop profile 的 link 依赖 + bundle + junction
  scripts/verify.mjs      # 改 check/test 与 evidence 断言
  test/isolated_dsh_e2e.mjs  # 临时 DSH_HOME + 真 DSH + Python Playwright
  test/ui_e2e.py             # Playwright 同步 API；截图 + RESULT_JSON 证据
  evidence/e2e/dsh-e2e.json  # 隔离 E2E 落盘（verify 读它）
  evidence/screenshots/*.png
```

最小可运行集合只有 `package.json` + `cordis.patch.yml` + `lib/index.js` + `lib/client.js`。
`install.mjs` / `verify.mjs` / E2E 是工程化样板，可后补，但需要时直接照下面的结构改写 `NAME`。

## 1. 最小 package.json / 入口 / dsh.client / cordis.patch.yml / host 形状

### 1.1 package.json（关键字段；样板 `dsh-composer-ai/package.json:1-48`）

```json
{
  "name": "dsh-human-deep-thinking",
  "version": "0.1.0",
  "type": "module",
  "main": "lib/index.js",
  "exports": {
    ".": "./lib/index.js",
    "./client": "./lib/client.js",
    "./package.json": "./package.json"
  },
  "files": ["lib", "scripts", "cordis.patch.yml", "README.md"],
  "scripts": {
    "check": "node --check lib/index.js && node --check lib/client.js",
    "test": "node --test test/*.test.mjs",
    "test:dsh": "node test/isolated_dsh_e2e.mjs",
    "verify": "node scripts/verify.mjs",
    "install:profile": "node scripts/install.mjs"
  },
  "engines": { "node": ">=22" },
  "dsh": {
    "bundle": { "patch": "./cordis.patch.yml" },
    "client": {
      "platform": "web",
      "immediately": true,
      "inject": [
        "@deepseek-ai/dsh-client-ui-conversation",
        "@deepseek-ai/dsh-client-ui-settings"
      ]
    }
  }
}
```

- `type: module` + `main` + `exports['./client']` + `dsh.bundle.patch` 四件套必须齐（`dsh-composer-ai/package.json:5-11,35-38`）。
- `dsh.client.platform` 固定 `"web"`；`immediately: true`；`inject` 是**客户端服务包名**，决定加载顺序/可用性（`dsh-composer-ai/package.json:39-46`）。`dsh-path-links`、`dsh-session-minimap` 同字段（`dsh-session-minimap/package.json:39-48`）。
- 不要加 `dependencies`：composer-ai 与 minimap 都是零运行时依赖（verify 还会断言 `dependencies` 为空，见 §5）。
- `files` 决定 npm 打包内容；`cordis.patch.yml` 与 `lib` 必须在里面。

### 1.2 cordis.patch.yml（完整 4 行，`dsh-composer-ai/cordis.patch.yml:1-4`）

```yaml
# dsh-human-deep-thinking: ...
- insert:
    - id: dsh-human-deep-thinking
      name: dsh-human-deep-thinking
```

顶层必须是数组；`- insert:` 里的 `id` 与 `name` 都用包名。

### 1.3 host `lib/index.js` 最小形状

纯客户端插件只需要空 Cordis 插件（`dsh-session-minimap/lib/index.js:1-10` 原文）：

```js
// Host half: client-only; the empty Cordis plugin lets the Loader discover dsh.client.
export const name = 'dsh-human-deep-thinking'
export function apply() {}
```

原因：DSH Loader 通过 host 插件发现包的 `dsh.client` bundle 并下发给 web client（`dsh-session-minimap/lib/index.js:2-4`）。
如果确实要 host 能力，composer-ai 的写法是导出 `inject = ['connection', 'llm', 'webServer']`，在 `apply(ctx)` 里 `ctx.connection.rpc.handle('/dsh-composer-ai', handler)`（`dsh-composer-ai/lib/index.js:15-17,451-462`）——新插件用不到就不要抄。

### 1.4 client `lib/client.js` 最小注册形状（无构建步骤）

样板 `dsh-composer-ai/lib/client.js:1-19,1061,1103-1104`：

```js
(function () {
  'use strict';
  if (window.__dshComposerAiBundle__ === true) return;
  if (!window.__ModuleLoader__ || typeof window.__ModuleLoader__.load !== 'function') return;
  try {
    window.__ModuleLoader__.load({
      id: 'dsh-human-deep-thinking',
      factory: function (require) {
        var module = { exports: {} };
        var exports = module.exports;
        var React = require('react');
        var h = React.createElement;
        function apply(ctx) { /* 挂载 UI、注册 slot、清理 effect */ }
        exports.apply = apply;
        exports.inject = ['slots'];            // 运行时 ctx 服务名
        return module.exports;
      }
    });
    window.__dshHumanDeepThinkingBundle__ = true;
  } catch (err) {
    try { console.error('[dsh-human-deep-thinking] bundle load failed', err); } catch (e) {}
  }
})();
```

- 注意两套 `inject` 不同：`package.json` 的 `dsh.client.inject` 是客户端服务**包名**（加载依赖）；`exports.inject` 是客户端运行时 `ctx` **服务名**（composer 用 `['slots', 'connection']`，minimap 用 `['sessions']`）。
- `ui_e2e.py` 通过 `document.querySelector('[data-dsh-cai-...]')` 找 UI，建议新插件 DOM 也带稳定的 `data-dsh-hdt-*` 属性。
- 纯客户端加载链：`dsh.profile.bundles` 含包名 → profile 的 `cordis.patch.yml` insert host → Loader 发现 `dsh.client` → 浏览器启动时 `__ModuleLoader__.load` 执行 `apply(ctx)`。因此安装后必须**完全重启**桌面端（`scripts/install.mjs:84`）。
- 判断是否被组合进 profile：`dsh --profile e2e --dump-config` 的 stdout 中应出现包名（`test/isolated_dsh_e2e.mjs:88-90`）。

## 2. install.mjs：写 desktop profile、卸载、备份

样板 `dsh-composer-ai/scripts/install.mjs:1-86`，新插件只需改 `NAME`（第 12 行）与检查文件列表（第 53 行）。

### 2.1 参数与路径

```text
node scripts/install.mjs [--profile desktop] [--home <DSH_HOME>] [--dry-run] [--uninstall]
profile = --profile || 'desktop'
dshHome = resolve(--home || ~/.dsh)
profileDir = <dshHome>/profiles/<profile>
pkgPath    = <profileDir>/package.json       # 不存在则 exit 1
linkPath   = <profileDir>/node_modules/<NAME>
```
对应 `install.mjs:13-29`。

### 2.2 安装时写什么（`install.mjs:36-57`）

```js
pkg.dependencies[NAME] = 'link:' + PLUGIN_DIR.replace(/\\/g, '/')   // link: 不是 file:
pkg.dsh.profile.bundles.push(NAME)                                  // 不重复 push
```
- `pkg.dependencies` / `pkg.dsh` / `pkg.dsh.profile.bundles` 缺则补默认值（`:36-39`）。
- 若 `lib/index.js` / `lib/client.js` 不存在，只写 warning 不中断（`:53-55`）。

### 2.3 备份 + 写盘（`install.mjs:59-64`）

- 先 `fs.copyFileSync(pkgPath, pkgPath + '.bak-' + NAME + '-' + <UTC timestamp YYYYMMDDHHMMSS>)`。
- 再 `JSON.stringify(pkg, null, 2) + '\n'` 写回 UTF-8。
- `--dry-run` 只打印 report JSON（`{plugin, profileDir, dryRun, uninstall, actions, warnings, packageJson, linkPath, backup, next}`），不写盘（`:41-86`）。

### 2.4 junction（`install.mjs:72-81`）

```js
fs.mkdirSync(path.dirname(linkPath), { recursive: true })
const stat = fs.lstatSync(linkPath)          // ENOENT 则 exists=false
if (stat.isSymbolicLink()) fs.unlinkSync(linkPath)   // 旧链接先删
else warnings.push('node_modules entry is a real directory; not replacing: ' + linkPath)  // 真目录不动
fs.symlinkSync(PLUGIN_DIR, linkPath, process.platform === 'win32' ? 'junction' : 'dir')
```

### 2.5 卸载（`install.mjs:43-48,65-70`）

- 删除 `pkg.dependencies[NAME]`；从 `bundles` splice 掉 `NAME`；把 `pkg.dsh.profile.bundles` 写回。
- 若 `lstat(linkPath).isSymbolicLink()` 则 `unlinkSync`；若是真实目录只 warning，**不删**。
- 卸载同样先备份 package.json。
- `report.next`：安装后 "Fully restart DeepSeek Harness (client bundles load at startup), then open any session."；卸载后 "Restart DeepSeek Harness to unload the plugin."（`:84`）。

### 2.6 命令

```powershell
cd C:\Git-repo-AI\6_Dev\DSH_Plugin\dsh-human-deep-thinking
node scripts/install.mjs --profile desktop --dry-run
node scripts/install.mjs --profile desktop
# 完全退出并重开桌面端
node scripts/install.mjs --profile desktop --uninstall
```

实测参考：本机 `~/.dsh/profiles/desktop/package.json` 已含 `"dsh-composer-ai": "link:C:/Git-repo-AI/6_Dev/DSH_Plugin/dsh-composer-ai"`，且 `dsh.profile.bundles` 末尾含 `dsh-composer-ai`。

## 3. isolated_dsh_e2e.mjs：真实 DSH 隔离测试（样板 143 行）

### 3.1 可覆盖环境变量（`test/isolated_dsh_e2e.mjs:13-17`）

| 变量 | 默认 | 用途 |
|---|---|---|
| `DSH_E2E_CMD` | `C:/Users/yuhang/AppData/Local/Programs/DeepSeek Harness/resources/runtime/cli/bin/dsh.cmd` | 真实 CLI |
| `DSH_CAI_DRIVER` | `ui_e2e.py` | Python UI 驱动 |
| `DSH_CAI_OUT` | `<plugin>/evidence` | 证据输出根 |
| `DSH_E2E_KEEP` | 关闭 | `1` 时保留临时目录并打印路径 |
| `DSH_E2E_PYTHON` | `python` | 运行驱动的 Python |

### 3.2 启动步骤（按顺序）

1. `tempRoot = mkdtemp(os.tmpdir()/dsh-composer-ai-e2e-)`；`home=tempRoot/home`；`work=tempRoot/work`；`DSH_HOME=home`；删除 `DSH_COMPOSER_AI_STORE`；设 `NO_PROXY=no_proxy=127.0.0.1,localhost`（`:40-48`）。
2. 凭据：从 `~/.dsh/.credentials.yaml`、`.env` 复制进临时 `home`；只记录布尔值，**不打印内容**（`:58-64`）。
3. 建 profile：
   ```js
   dshSync(['--profile','e2e','--from-default-profile','web','--dump-config'], env, work)
   // Windows: spawnSync('cmd.exe', ['/d','/s','/c','call', DSH_CMD, ...args], {cwd, env, timeout:180000, windowsHide:true})
   ```
   断言 `<home>/profiles/e2e/package.json` 存在（`:21-24,65-66`）。
4. 模型 overlay（关键坑）：web 模板默认 `deepseek-official`（API key 路线），桌面已登录的是 `deepseek-account`。往隔离 profile 的 `cordis.patch.yml` 追加（`:68-74`）：
   ```yaml
   - id: agent-default-model
     name: '@deepseek-ai/dsh-agent-default-model'
     config:
       provider: deepseek-account
       model: deepseek-flash
       reasoningEffort: low
   ```
   若原文件是 `[]`，先 `.replace(/^\s*\[\]\s*$/m, '')` 再拼接（`:72`）。
5. 装插件到隔离 profile：`dependencies[NAME] = 'file:' + PLUGIN_DIR.replace(/\\/g,'/')`（与 install.mjs 的 `link:` 不同）、`bundles.push(NAME)`、`node_modules/<NAME>` 用 junction/symlink（`:75-87`）；再 `dsh --profile e2e --dump-config`，断言 stdout 含包名（`:88-91`）。
6. 工作区夹具：写 `<home>/storages/workspace.json`（`:92-101`）：
   ```json
   {
     "unit": { "name": "workspace", "version": 2 },
     "global": { "initialized": true, "defaultWorkspaceId": "<uuid>", "workspaceIds": ["<uuid>"], "archivedSessionIds": [], "pinnedSessionIds": [] },
     "tables": { "workspaces": { "<uuid>": { "path": "<work>", "title": "composer-ai-e2e", "sessionIds": [], "createdAt": "<iso>", "updatedAt": "<iso>" } } }
   }
   ```
7. 启动真实 host（`:102-105`）：
   ```js
   launcher = spawn('cmd.exe', ['/d','/s','/c','call', DSH_CMD,
     '--profile','e2e','--host','127.0.0.1','--port','0','--no-open'],
     { cwd: work, env, stdio: ['ignore', outFd, errFd], windowsHide: true })
   ```
   stdout/stderr 用 `fs.openSync` 重定向到 `tempRoot/host-out.log` / `host-err.log`。**端口用 0 让系统分配**。
8. 解析 URL（`:106-115`）：
   ```js
   const text = fs.readFileSync(hostOut, 'utf8')
   const m = /dsh web:\s*(https?:\/\/[^\s]+)/.exec(text)
   // 90s 内轮询出现；再 fetch(hostUrl, {redirect:'manual'}) 等 20s 内出现 200..499
   ```
9. 跑 Python 驱动（`:116-122`）：
   ```js
   spawnSync(process.env.DSH_E2E_PYTHON || 'python', [DRIVER, hostUrl, SHOTS_DIR], {
     encoding: 'utf8', timeout: 420000, maxBuffer: 8*1024*1024,
     env: { ...process.env, PYTHONIOENCODING: 'utf-8', NO_PROXY: '127.0.0.1,localhost',
            no_proxy: '127.0.0.1,localhost', DSH_CAI_SHOTS: SHOTS_DIR, DSH_CAI_HOME: home }
   })
   ```
   从 stdout 找以 `RESULT_JSON=` 开头的行并 `JSON.parse`；要求 `py.status===0 && report.ok`。
10. 收尾（`:33-36,125-141`）：`taskkill.exe /PID <pid> /T /F` 杀进程树；非 KEEP 时 `rmSync(tempRoot, {recursive:true,force:true})`；写 `evidence/e2e/dsh-e2e.json`：`{version:1, ok, startedAt, finishedAt, pluginDir, hostUrl, hostOutTail, hostErrTail, steps, ui}`；`process.exitCode = ok ? 0 : 1`。

### 3.3 坑（已观察/设计事实）

- **端口**：`--port 0`；从 stdout 的 `dsh web: <url>` 拿带 token 的 URL，轮询期间 host 可能还没打印，等待上限 90s。
- **超时**：`--dump-config` 180s；URL 90s；HTTP 20s；Python 驱动 420s（真实模型会话会更慢）。驱动默认 `page.set_default_timeout(12000)`，`wait_idle` 150s、`wait_review` 120s 是 ui_e2e 自己的超时。
- **凭据**：`.credentials.yaml` 必须存在才记 pass（`:64`）；绝不能打印/落盘 token。`redact` 把 `token=...` 替换为 `token=[REDACTED]`（`:19`），`hostUrl`、stdout/stderr 尾部都过 redact。
- **网络**：设 `NO_PROXY/no_proxy`；Playwright 用 `launch(headless=True, args=['--no-proxy-server'])` 与 `ignore_https_errors=True`，否则本机回环可能被系统代理拦截。
- **模型路线**：只复制凭据不够，web 模板默认路线与桌面账号路线不同，必须加 `agent-default-model` overlay；否则真实生成会失败。
- **工作区**：不写 `storages/workspace.json` 夹具，可能没有默认 workspace/会话入口，UI 驱动等不到 dock。
- **SPA 等待**：ui_e2e 先 `goto(url, wait_until='domcontentloaded', timeout=30000)` + `wait_for_timeout(3200)`；需点击预览说明的「继续/Continue」再发消息等 dock 挂载（`ui_e2e.py:137-154`）。
- **超时与残留**：异常路径也要 `finally` 杀 `launcher.pid` 进程树并清理 tempRoot；`DSH_E2E_KEEP=1` 只用于调试保留。
- **PowerShell/cmd**：DSH 是 `.cmd` 包装（`ELECTRON_RUN_AS_NODE=1` + `DeepSeek Harness.exe ... dsh-desktop-host/lib/cli.js`），Node 里用 `cmd.exe /d /s /c call ...` 调，`cwd` 设成临时工作区。
- **不要用管道接 host stdout**：重定向到文件再读，避免管道缓冲区阻塞。
- **证据**：`ui` 为空/`ui.ok!==true` 时整体必须 fail；`report` 解析失败不能当通过。

## 4. Playwright：Python、依赖、截图与 JSON 证据

### 4.1 本机实测可用性（已运行）

| 项 | 结果 |
|---|---|
| Python | 3.13.12，`C:\Users\yuhang\miniconda3\python.exe`（驱动用 `python` 即可） |
| Playwright | 1.61.0（`C:\Users\yuhang\miniconda3\Lib\site-packages\playwright`） |
| Chromium | `python -c` 实测 `sync_playwright().start().chromium.launch(headless=True, args=['--no-proxy-server'])` 成功，`b.version` = 153.0.8010.12 |
| Node | v22.16.0（`C:\Program Files\nodejs\node.exe`） |

驱动只有标准库 + `playwright.sync_api`：`import json, os, pathlib, sys, time, traceback, urllib.request, urllib.error; from playwright.sync_api import sync_playwright`（`test/ui_e2e.py:1-4`）。不需要 pytest。

### 4.2 驱动骨架（`test/ui_e2e.py`）

```python
url, shots = sys.argv[1], pathlib.Path(sys.argv[2])
shots.mkdir(parents=True, exist_ok=True)
log_path = shots / "ui-e2e.log"
checks, info, errors = [], {}, []

def check(cid, ok, detail, evidence=None):
    checks.append({"id": cid, "status": "pass" if ok else "fail", "detail": str(detail), "evidence": evidence})
    # 同时写 stdout 与 ui-e2e.log

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, args=["--no-proxy-server"])
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, ignore_https_errors=True)
    page = ctx.new_page()
    page.set_default_timeout(12000)
    page.on("pageerror", lambda e: errors.append("pageerror:" + str(e)[:500]))
    page.on("console", lambda m: errors.append("console:" + m.text[:500]) if m.type == "error" else None)
    try:
        page.goto(url, wait_until="domcontentloaded", timeout=30000)
        page.wait_for_timeout(3200)
        # 关闭预览说明 / 发一句话 / 等插件 UI 挂载 ...
        page.screenshot(path=str(shots / "01-dock.png"), timeout=8000)
    except Exception:
        info["fatal"] = traceback.format_exc()[-3000:]
        try: page.screenshot(path=str(shots / "99-fatal.png"), timeout=5000)
        except Exception: pass
    finally:
        info["errors"] = errors
        browser.close()

ok = bool(checks) and all(c["status"] == "pass" for c in checks) and not info.get("fatal")
report = {"ok": ok, "checks": checks, "info": info}
print("RESULT_JSON=" + json.dumps(report, ensure_ascii=False))
sys.exit(0 if ok else 1)
```

对应 `ui_e2e.py:203-209,554-575`。

### 4.3 截图与 JSON 证据约定

- 截图目录：由 Node 传入 `SHOTS_DIR = <plugin>/evidence/screenshots`；失败时另存 `99-fatal.png` 并写 `info.fatal`（`ui_e2e.py:557-563`）。
- 当前已有命名：`01-dock.png`、`02-quick-prompts.png`、`03-session-editor.png`、`04-settings.png`、`05-polish-review.png`、`06-after-apply.png`、`07-conflict-guard.png`、`99-fatal.png`（`dsh-composer-ai/evidence/e2e/screenshots/`）。单张 56–137 KB。
- `check()` 条目：`{id, status:'pass'|'fail', detail, evidence}`；`info` 里放 `signedIn`、`finalState`（含 DOM 标志）、`hostStore`（回读宿主存储）、`errors`（pageerror/console error）。
- Python 驱动把最终 JSON 打到 stdout 的 `RESULT_JSON=` 行；Node `isolated_dsh_e2e.mjs:118-121` 解析后合入 `evidence/e2e/dsh-e2e.json` 的 `ui` 字段。
- 负向安全检查样例：未认证 `POST <base>/dsh-composer-ai/prompts/get`（`client-request` envelope）必须返回 401/403（`ui_e2e.py:186-201`）。
- 安装/截图/日志均为 UTF-8；`PYTHONIOENCODING=utf-8` 由 Node 传入（`isolated_dsh_e2e.mjs:116`）。

## 5. verify.mjs：输入、退出码、negative 模式

样板 `dsh-composer-ai/scripts/verify.mjs:1-74`。

### 5.1 输入与 CLI

```powershell
node scripts/verify.mjs              # 正常模式
node scripts/verify.mjs --negative   # 注入一个必失败 check，必须 exit 1
```
`NEGATIVE = process.argv.includes('--negative')`（`:10`）。`ROOT = resolve(scriptDir, '..')`（`:9`）。

### 5.2 检查结构（`checks[] = {id,status,detail,evidence?}`）

| 检查 | 做法 | 证据字段 |
|---|---|---|
| `syntax-check` | `npm run check`（Windows `spawnSync('cmd.exe',['/d','/s','/c','npm','run',script])`，timeout 180s；非 Windows 直接 `npm`） | `{exitCode, stderr}` |
| `unit-tests` | `npm run test`；要求 exit 0 且解析 stdout 的 `# pass N`/`# fail N`，fail=0 | `{exitCode, passed, failed, tail}` |
| `implementation-markers` | 读 `lib/index.js`、`lib/client.js`、`package.json`，对关键字符串/结构逐一 contains；`zeroRuntimeDeps` 断言无 dependencies | markers 对象 |
| `e2e-evidence-present` | `evidence/e2e/dsh-e2e.json` 存在且 `evidence.ok===true && ui.ok===true` | `{startedAt,finishedAt,host}` |
| `e2e-check-count` | `ui.checks.length >= 36` 且失败数 0（新插件按自己的数量改阈值） | `{count,failed}` |
| `e2e-required-cases` | 必需 check id 全部存在 | `{missing}` |
| `e2e-final-state` | 断言 `ui.info.finalState` 各标志与 `errors` 为空 | 最终状态对象 |
| `e2e-host-store` | 回读 `ui.info.hostStore`（如 revision 与首条 title） | 摘要 |
| `negative-intentional-failure` | 仅 `--negative`：`add('negative-intentional-failure', false, 'Injected ...')` | — |

失败证据文件缺失时 `add('e2e-evidence-present', false, ...)`，不会抛异常（`:49-51`）。

### 5.3 输出与退出码（`:69-74`）

```js
const failedFinal = checks.filter(item => item.status !== 'pass')
const report = { mode: NEGATIVE ? 'negative' : 'normal', ok: failedFinal.length === 0,
                 generatedAt: new Date().toISOString(), checks, failed: failedFinal.map(i => i.id) }
fs.writeFileSync(path.join(ROOT,'evidence','verify-report.json'), JSON.stringify(report,null,2)+'\n')
console.log(JSON.stringify({mode:report.mode, ok:report.ok, checks:checks.length, failed:report.failed}))
process.exit(failedFinal.length === 0 ? 0 : 1)
```

- 每行 `PASS <id> :: <detail>` / `FAIL <id> :: <detail>` 打到 stdout（`:14`）。
- 退出码：0 = 全部 pass；1 = 任意 fail（含 negative 注入）。**negative 模式验收：必须观察到 exit 1 且 `mode:'negative'`、`failed` 含 `negative-intentional-failure`。**
- **重要**：verify 不自己跑 E2E，只审计已经落盘的隔离 E2E 证据（并跑 check/unit tests）。跑完 `npm run test:dsh` 后证据被覆盖，再跑 verify。

## 6. 当前真实 DSH 版本与工具链

| 项 | 实测值 / 来源 |
|---|---|
| Desktop app | `@deepseek-ai/dsh-desktop` **0.3.0-rc.4**（`resources/app.asar` 内 package.json；`dshBuildCommit=63fc956a03bd0f5959dc06614651ee8016a6b53e`） |
| CLI | `dsh.cmd --version` → **0.3.0-rc.4**；路径 `C:/Users/yuhang/AppData/Local/Programs/DeepSeek Harness/resources/runtime/cli/bin/dsh.cmd` |
| DSH 捆绑运行时 | `resources/runtime/versions.json`：node 24.22.3、pnpm 11.28.5 |
| 本机 Node | v22.16.0（`C:/Program Files/nodejs/node.exe`）；`engines.node >= 22` 满足 |
| 本机 Python | 3.13.12（`C:/Users/yuhang/miniconda3/python.exe`） |
| Playwright | 1.61.0 + Chromium 153.0.8010.12（已实际 launch 验证） |
| desktop profile | `C:/Users/yuhang/.dsh/profiles/desktop/package.json` 已装 `dsh-composer-ai`（`link:` + bundles 末尾） |
| `dsh plugin` 命令 | `dsh plugin --profile <name> add/remove ...` 会把参数转发给 profile 目录的 pnpm（`dsh plugin --help` 实测）；样板不用它，而是直接改 profile package.json + junction |

### 快速验收命令（新插件落地后照此跑）

```powershell
cd C:\Git-repo-AI\6_Dev\DSH_Plugin\dsh-human-deep-thinking
npm run check
npm test
npm run test:dsh       # 需要真实凭据；会写 evidence/e2e/dsh-e2e.json + screenshots
node scripts/verify.mjs
node scripts/verify.mjs --negative   # 预期 exit 1
node scripts/install.mjs --profile desktop --dry-run
node scripts/install.mjs --profile desktop
# 完全退出并重启 DeepSeek Harness
```

---

### 来源文件索引（本笔记所有行号均来自这些文件）

- `dsh-composer-ai/package.json` / `cordis.patch.yml` / `lib/index.js` / `lib/client.js`
- `dsh-composer-ai/scripts/install.mjs`（86 行） / `scripts/verify.mjs`（74 行）
- `dsh-composer-ai/test/isolated_dsh_e2e.mjs`（143 行） / `test/ui_e2e.py`（575 行）
- `dsh-composer-ai/evidence/e2e/dsh-e2e.json`、`evidence/verify-report.json`、`evidence/e2e/screenshots/`
- `dsh-session-minimap/lib/index.js`（10 行空 host）、`dsh-session-minimap/package.json`
- 本机：`C:/Users/yuhang/AppData/Local/Programs/DeepSeek Harness/resources/{app.asar,runtime/versions.json,runtime/cli/bin/dsh.cmd}`、`C:/Users/yuhang/.dsh/profiles/desktop/package.json`
