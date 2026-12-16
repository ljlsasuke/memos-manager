# flomo 导入 — 未完成事项与交接说明

> 分支：`flomo/import`  
> 最近提交：`cc71d4d feat: 全局化实例与导入状态并支持任务恢复`  
> 状态：导入链路完整可用；P0 与 P1（性能与可观测性）均已完成；P2 内部链接未做（需产品决策）。

## 原始问题清单与状态

1. **导入预览标签溢出** — 已修复（P0）：`tagSection / tagLabel / tagList` 支持换行，标签不再溢出
2. **导入太慢 / 缺少日志与进度面板** — 部分完成，主要在 P1：当前只有计数进度，缺少耗时/速率/重试统计与后端导入日志（见下方 P1）
3. **flomo 笔记内部链接 / 引用关系失效** — 未实现（见下方 P2）：导出 ZIP 不含 memo_id 映射，无法自动转为 Memos 内部引用，当前保留原始 flomo 外链
4. **导入中切换路由后前端导入状态消失** — 已修复（P0）：导入状态与轮询提升到 `web/src/stores/flomoImport.ts`，后端新增 `flomo.currentJob` 与 `~/.memos-manager/flomo-job.json` 快照，切路由/刷新/后端重启后尽量恢复；仍存在刷新后预览区丢失（需重新上传才能重试预览）
5. **从其他页面切到实例管理时先空白再显示（组件自己持有状态）** — 已修复（P0）：`web/src/stores/app.ts` 在 App 根层统一持有 `system` / `instances` / `loading` 并轮询，实例管理页只做状态投影，首次加载显示加载态而不是空白

## 当前已完成

### 后端

- `server/src/import/flomo/`
  - `parser.ts`：解析 flomo 导出 ZIP（HTML 正文转 Markdown、标签、图片、语音及转写；zip slip / `__MACOSX` 防护；大小与文件数限制）
  - `time.ts`：flomo 本地时间 + 时区偏移 → RFC3339 UTC
  - `memos-client.ts`：Memos 26.11.x REST 客户端（`POST /api/memos`、`POST /api/attachments`，Bearer token，429/5xx 退避重试，401/403 明确失败）
  - `importer.ts`：逐条创建 memo（保留 `createTime`）、上传图片/语音附件、语音转写写入正文引用块
  - `fingerprint.ts`：时间 + 正文 + 媒体内容哈希生成指纹
  - `storage.ts`：`~/.memos-manager/flomo-tokens.json`（实例 token）、`flomo-imports.json`（去重账本）
  - `service.ts`：预览会话（内存 30 分钟）、导入任务、取消、自动启动未运行实例、`currentJob()`、任务快照 `~/.memos-manager/flomo-job.json`
- oRPC 契约：`flomo.tokenStatus / startImport / job / currentJob / cancelJob`
- 上传解析：`POST /api/import/flomo/preview`（multipart，500MB 上限，`Bun.serve.maxRequestBodySize` 已放宽）
- 管理端测试：50 个服务端测试通过（parser / client / importer / service / rpc，含导入链路集成测试）

### 前端

- `web/src/pages/Import/Import.tsx`：三步向导（上传解析预览 → 选/新建目标实例 + token + 时区 + 去重 → 进度/结果/取消）
- `web/src/stores/app.ts`：全局 `system` / `instances` / `loading` / `error`，App 根层 3s 轮询；实例页与导入页共用
- `web/src/stores/flomoImport.ts`：导入状态与轮询提升到模块级，切路由不丢；启动时通过 `currentJob` 恢复最近任务
- 标签预览换行修复
- `web/vite.config.ts`：开发模式 `/api` 和 `/rpc` 都代理到 8099

### 验证清单与状态（P0 后）

| #   | 验证项                                                                              | 状态      | 说明                                                                             |
| --- | ----------------------------------------------------------------------------------- | --------- | -------------------------------------------------------------------------------- |
| 1   | 标签布局：上传同一份 flomo ZIP 看预览标签是否正常换行                               | ✅ 已验证 | 用户已确认正常                                                                   |
| 2   | 导入中切路由：开始导入后切到实例管理/设置再切回，进度面板仍在且实例页不空白         | ✅ 已验证 | 用户已确认正常                                                                   |
| 3   | 刷新页面恢复：导入过程中刷新浏览器，通过 `currentJob` 恢复进度并继续轮询            | ✅ 已验证 | 刷新后上传的预览会话不会保留（预览区为空），但进度区恢复；运行中的任务可继续取消 |
| 4   | 已完成任务恢复：导入结束后切走再回/刷新页面，后端重启 30 分钟内打开也能看到上次结果 | ✅ 已验证 | `~/.memos-manager/flomo-job.json` 快照工作正常                                   |
| 5   | 导入过程中后端仍在跑 / 账本增长确认                                                 | ✅ 已验证 | 1836 条导入中实测账本 10 秒增长 20 条（≈2 条/秒），`flomo-imports.json` 持续更新 |

其他已确认/待确认：

- 用户已验证 1、2、3、4、5 全部通过；去重（同一 ZIP 重跑全部跳过）与创建时间也已实测确认；图片展示、音频内联播放、语音转写正文也已实测确认（2026-12-16）

## 未完成事项

### P1：导入性能与可观测性（已完成，2026-12-16）

> 调研过程：原判断「账本全量重写是主要嫌疑」实测不成立（2336 次全量原子写共 2.9s，占 ~0.3%）。
> 插桩后定位真因：**Memos 26.x 内置 API 限流**——`write_user` 120 条/分钟/用户，滑动窗口，429 + Retry-After。
> 该限流防公网爆破/滥用，对本机私有实例属误伤；数值硬编码于 `internal/ratelimit`，无配置可调，只有开关。

**已实施**：

1. **插桩**：`FlomoJob` 增加 `elapsedMs / requestCount / retryCount / avgRequestMs / ratePerMinute / etaMs / logFile`；`MemosClient` 每请求回调 `onRequestDone`（耗时/尝试次数/重试等待）；JSONL 结构化日志 `~/.memos-manager/logs/flomo-<jobId>.jsonl`（request / note / progress / finish 四类事件，**不记录笔记正文**）；前端进度面板显示已用时间/速度/剩余/平均请求/重试数
2. **设置页新增「关闭实例 API 限流」**：`instances.json` 持久化 `rateLimitDisabled`，spawn 时附加 `--rate-limit=false`（含 noArgs 实例）；旧状态文件默认 false 保持 Memos 原生行为；切换后提示需重启实例生效；MemosClient 的 429 退避保留作兜底

**实测验证**（同一份 500 条 + 100 图 ZIP 前后对比）：

| 指标     | 限流开启    | 限流关闭                 |
| -------- | ----------- | ------------------------ |
| 总耗时   | 247s        | **55s**（4.5×）          |
| 重试次数 | 155         | **0**                    |
| 平均请求 | 408ms       | 89ms（回到真实处理成本） |
| 单条 p90 | 1094ms      | 189ms                    |
| 吞吐     | 122 条/分钟 | **550 条/分钟**          |

推算 1836 条真实数据：约 15-20 分钟 → **约 3.5 分钟**。

**不再需要**：worker pool 并发化（剩余耗时全是 Memos 服务端真实处理，无等待可压缩，并发反增 SQLite 锁风险）；账本批量落盘（3s 占比过小）；定时快照（可选未做：当前崩溃后任务标失败、重新上传 ZIP 重试，账本保证不重复）

### P2：flomo 内部链接

- flomo 导出 ZIP 的 HTML **不包含每篇笔记的 memo_id**，因此无法把 `https://v.flomoapp.com/mine/?memo_id=...` 自动映射成目标导出笔记，也就无法生成 Memos 内部引用（`relations`）
- 当前行为：原始 flomo URL 作为普通链接保留在正文中（可点击跳回 flomo）
- 可选项（未做，需产品决策）：
  - 在导入页/文档说明这是已知限制
  - 可选后处理工具：提供映射表，或用户登录 flomo 网页后人工/半自动补链（涉及隐私与登录态，不纳入纯本地导入默认流程）
  - 基于时间/内容摘要的启发式匹配不可靠，不建议做默认

### 剩余待办

**P2：flomo 内部链接**（见上，唯一剩余项，需产品决策：标注已知限制 / 半自动补链 / 启发式匹配（不建议））

## 关键决策/约定

- 最低支持 Memos `26.11.3`，不做旧版本兼容
- 需要 Memos Access Token（每实例保存在 `~/.memos-manager/flomo-tokens.json`，明文本地存储）；不需要 flomo API / 登录
- 不做直接写 SQLite；一律走 Memos REST API（Memos 26.x 有内置写入限流 120 条/分钟，管理器默认以 `--rate-limit=false` 拉起实例关闭之；客户端 429 退避兜底）
- flomo 时间无时区：默认浏览器时区偏移，可在导入页修改（分钟，东八区 480）
- 去重：按「时间 + 正文 + 媒体哈希」指纹，账本按实例 ID 分组
- 任务中断/重试：账本保证已成功笔记不重复；失败/中断任务可重新上传同一 ZIP 后重试
- 附属数据清理分层：编排层（`service.removeInstance`）只声明「实例已删除」，具体清理由归属模块实现（flomo → `FlomoImportService.onInstanceRemoved`；实例日志 → `manager.forgetLog`），存储形式（JSON/SQLite）变化不外泄到编排层
- 测试约定：测到哪层 mock 到哪层——RPC/状态机用内存 fake 不落盘（10~30ms）；存储/清理/持久化类测试用真实 tmp 目录（`mkdtemp`，每测试独立、afterEach 清理），不 mock 文件系统（Windows 路径行为只有真实 FS 能暴露）

## 启动与验证

```bash
# 开发
bun install
bun run dev        # 前端 127.0.0.1:5173，后端 127.0.0.1:8099

# 正式
bun run build
bun run start      # 127.0.0.1:8099

# 检查（按 AGENTS.md 顺序）
bun run fmt
bun run lint
bun run typecheck
bun run build
bun run test
```

本地数据位置（不含笔记正文）：

- `~/.memos-manager/flomo-tokens.json`：实例 token
- `~/.memos-manager/flomo-imports.json`：去重账本
- `~/.memos-manager/flomo-job.json`：最近一次导入任务快照
