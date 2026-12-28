# dsh-human-deep-thinking

> *Agent 在 deep think，人也不能输。* 给 DeepSeek Harness 输入框装一个可自嘲、可关闭的“人类深度思考”门槛。

## 功能（0.1.10）

- **六档时间门槛 + 关**：`Low 30s`、`Medium 1m`、`High 2m`、`Extra high 3m`、`Max 5m`、`Ultra 10m`；用 **一条 0–6 滑条**选择（0=关、1=Low … 6=Ultra），`关` 立即发送。计时从草稿第一次出现非空输入开始。
- **必须带媒体**：勾选后，消息必须含 DSH 原生图片附件，或草稿中已有 Markdown 图片 / `data:image|audio|video/...` 媒体嵌入。**没有「＋媒体」按钮，插件也不设 1.5MB 上限**（旧上限是插件自定，不是 DSH 限制）。
- **极限努力（Persistent / Ultra Work）**：连续打字或语音转写进草稿每次 **+1**（100 次编辑到 100）；停顿超过 2.5 秒后以 8 点/秒衰减；达到 100 才可发送。
- **可见状态**：输入框上方 dock 显示倒计时、媒体状态、努力值条与当前缺口；被拦下会抖动并提示原因。
- **设置持久化**：模式与两个开关保存在浏览器 `localStorage`；刷新页面仍在。

## 玩法

1. 打开任意会话，输入框上方出现「人类深度思考」dock；它与下方输入框卡片**同宽居中**。
2. 把时间滑条拖到 `Low 30s` … `Ultra 10m` 中任意一档，写点东西，再按 Enter 或点发送——没到时间会被拦下，草稿保留。
3. 想练“别敷衍”，打开「必须带媒体」：直接用 DSH 自带的图片按钮/粘贴插图，或在草稿里放 Markdown 图片/媒体嵌入；插件只看对话框里有没有。
4. 想练一口气干完，打开「极限努力」，不停打字（或让语音输入持续转写）；每次编辑 +1，停顿就掉努力值，回到 100 才再次放行。
5. 随时切回「关」，或者把两个开关关掉，就恢复自由发送。

## 安装

要求：DeepSeek Harness Web/Desktop（本机 0.3.0-rc.4 实测），Node.js ≥ 22。

```powershell
cd C:\Git-repo-AI\6_Dev\DSH_Plugin\dsh-human-deep-thinking
node scripts/install.mjs --profile desktop --dry-run
node scripts/install.mjs --profile desktop
# 完全退出并重新打开 DeepSeek Harness（客户端 bundle 在启动时加载）
```

卸载：

```powershell
node scripts/install.mjs --profile desktop --uninstall
```

## 验收

```powershell
npm run build:client
node --test test/core.test.mjs   # 28/28
npm run test:dsh                 # 隔离真实 DSH + Playwright，含真实 30s 等待
node scripts/verify.mjs          # 退出码 0
node scripts/verify.mjs --negative   # 预期退出码 1
```

## 边界（请先看）

- 这是*自愿的自律玩具*，不是权限或防作弊系统：切回「关」即可发送。
- 客户端在 document 捕获阶段拦截 Enter/Ctrl/Meta+Enter 与明确识别的 `button[class*="_primary"]` 发送按钮；IME 组合中、命令菜单打开时不拦。DSH 若更改输入区 DOM 结构，守卫可能需要更新；E2E 是回归依据。
- DSH 原生附件仅支持图片；插件**不再提供文件选择器**，也没有 1.5MB 限制。音频/视频需要你已在草稿中以 Markdown/data 媒体嵌入（或宿主未来支持的附件类型）；DSH 自身的原生图片上传限制仍独立生效。
- 计时/努力值状态按 `sessionId` 保存在内存，刷新会重置；设置存在 `localStorage`，刷新保留。
- 程序化调用 `inputActions.submit()` 的第三方插件不受这个客户端守卫约束。
- 插件不访问网络、不写宿主机文件、不改 DSH 宿主源码。

## 0.1.10 变更

- 档位胶囊固定宽度 132px + 12px 间距，滑条长度不再随 Ultra/Medium/High 文字长短变化；轨道渐变、填充内高光、圆柄中心档位色小圆点润色。

## 0.1.9 变更

- 布局顺序：第一排 `标题 → 滑条（中间）→ 档位胶囊 → 开关`；第二排状态指标独占底行靠左。

## 0.1.8 变更

- 高度浓缩：三层改两层（第一排标题+档位胶囊+开关，第二排粗滑条+状态指标并排）；轨道 30→24px、圆柄 38→32px，去掉 hint 文案。

## 0.1.7 变更

- 按对照页落地粗药丸滑条：30px 轨道 + 38px 圆柄 + 轨道刻度点；分档换色（Low 绿 / Medium 青 / High 蓝 / Extra high 紫 / Max 橙 / Ultra 横向彩虹），胶囊同步档位色。

## 0.1.6 变更

- 滑条回到第一排的短宽条；轨道加粗到 10px、圆柄 24px、刻度点 5px（用户澄清要“宽”不是“长”）。

## 0.1.5 变更

- 滑条独占第二排并横跨整栏（去掉 430px 上限）：第一排标题+两个开关，第二排整行长滑条+档位胶囊，第三排状态指标。

## 0.1.4 变更

- 滑条改为 GPT 风格自定义外观：4px 细轨道 + 蓝色进度、白圆柄带阴影/悬停放大/聚焦光环、7 个刻度点、浅蓝胶囊档位标签。

## 0.1.3 变更

- 时间档从 7 个按钮收成一条 0–6 range 滑条，旁边显示当前档位标签；没有时间按钮组了。

## 0.1.2 变更

- 删除「＋媒体」按钮、隐藏文件选择器与 1.5MB 限制（该限制是插件自定，不是 DSH 限制）；媒体门槛改为只检测对话框内容。
- 时间等级扩为 Low 30s / Medium 1m / High 2m / Extra high 3m / Max 5m / Ultra 10m（外加关）。
- 努力值成长由每次 +5 放慢为每次 +1（100 次编辑到 100）。

## 文件

| 文件 | 作用 |
|---|---|
| `lib/core.js` | 纯状态机（唯一真源）：计时、媒体、努力值、evaluate |
| `src/client.template.js` + `scripts/build-client.mjs` | 客户端模板与内联构建脚本 |
| `lib/client.js` | 构建产物：dock、发送守卫、localStorage |
| `lib/index.js` | 空 Cordis host（让 Loader 发现 `dsh.client`） |
| `scripts/install.mjs` | profile 安装/卸载（link + junction + 备份） |
| `test/core.test.mjs` | Node 纯状态机单测（28） |
| `test/isolated_dsh_e2e.mjs` + `test/ui_e2e.py` | 隔离真实 DSH + Playwright 验收（36 项） |
| `scripts/verify.mjs` | 静态检查 + 单测 + E2E 证据审计（含 `--negative`） |

完整产品/技术手册与 spec 见仓库 `docs/` 与 `specs/007-human-deep-thinking/`。
