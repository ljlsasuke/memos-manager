import * as z from 'zod'

export const InstanceStatusSchema = z.enum(['running', 'starting', 'stopping', 'stopped', 'error'])
export type Status = z.infer<typeof InstanceStatusSchema>

/** 一条被管理实例的记录（instances.json 里的形态） */
export const InstanceSchema = z.object({
  id: z.string(),
  name: z.string(),
  dataDir: z.string(),
  port: z.number(),
  autoStart: z.boolean(),
  createdAt: z.string(),
})
export type Instance = z.infer<typeof InstanceSchema>

/** 前端表单/接口提交的实例字段；create 和 update 都允许缺省部分字段 */
export const InstanceFieldsSchema = z.object({
  name: z.string().optional(),
  port: z.number().optional(),
  dataDir: z.string().optional(),
  autoStart: z.boolean().optional(),
})
export type InstanceFields = z.infer<typeof InstanceFieldsSchema>

/** 新建/编辑实例时的完整表单值 */
export const FormValuesSchema = InstanceFieldsSchema.extend({
  name: z.string(),
  port: z.number(),
  dataDir: z.string(),
  autoStart: z.boolean(),
})
export type FormValues = z.infer<typeof FormValuesSchema>

/** 实例运行态视图（GET /instances 的元素） */
export const InstanceViewSchema = InstanceSchema.extend({
  status: InstanceStatusSchema,
  healthy: z.boolean(),
  pid: z.number().nullable(),
  owned: z.boolean(),
  url: z.string(),
  exe: z.string(),
  version: z.string().nullable(),
  lastStartedAt: z.string().nullable(),
  error: z.string().nullable(),
  portFree: z.boolean(),
})
export type InstanceView = z.infer<typeof InstanceViewSchema>

/** 管理器运行环境与全局配置 */
export const SystemInfoSchema = z.object({
  platform: z.string(),
  managerPort: z.number(),
  managerHost: z.string(),
  home: z.string(),
  memosExe: z.string(),
  memosExists: z.boolean(),
  memosVersion: z.string().nullable(),
  defaultDataDir: z.string(),
  defaultPort: z.number(),
  webDist: z.string().nullable(),
  /** 启动实例时是否传入 --rate-limit=false（需重启实例生效） */
  rateLimitDisabled: z.boolean(),
})
export type SystemInfo = z.infer<typeof SystemInfoSchema>

/** 校验 memos 可执行文件的结果 */
export const VerifyResultSchema = z.object({
  ok: z.boolean(),
  version: z.string().nullable(),
  error: z.string().nullable(),
})
export type VerifyResult = z.infer<typeof VerifyResultSchema>

/** 数据目录合法性检查结果（表单选完目录后的实时检查） */
export const DataDirCheckSchema = z.object({
  ok: z.boolean(),
  /** 合法时给用户的提示（可能为空），不合法时是理由 */
  message: z.string(),
})
export type DataDirCheck = z.infer<typeof DataDirCheckSchema>

/** 目录浏览的一层结果 */
export const DirListingSchema = z.object({
  dir: z.string(),
  parent: z.string().nullable(),
  dirs: z.array(z.string()),
  files: z.array(z.string()),
})
export type DirListing = z.infer<typeof DirListingSchema>

/** 实例日志尾部 */
export const LogsResultSchema = z.object({
  path: z.string(),
  content: z.string(),
  exists: z.boolean(),
})
export type LogsResult = z.infer<typeof LogsResultSchema>

export const FreePortResultSchema = z.object({ port: z.number() })
export type FreePortResult = z.infer<typeof FreePortResultSchema>

export const OkResultSchema = z.object({ ok: z.literal(true) })
export type OkResult = z.infer<typeof OkResultSchema>

/** flomo 导入预览 */
export const FlomoPreviewNoteSchema = z.object({
  index: z.number(),
  timestamp: z.string(),
  preview: z.string(),
  tags: z.array(z.string()),
  imageCount: z.number(),
  audioCount: z.number(),
  hasTranscript: z.boolean(),
})
export type FlomoPreviewNote = z.infer<typeof FlomoPreviewNoteSchema>

export const FlomoPreviewSchema = z.object({
  sessionId: z.string(),
  filename: z.string(),
  summary: z.object({
    total: z.number(),
    skipped: z.number(),
    withImages: z.number(),
    withAudio: z.number(),
    imageCount: z.number(),
    audioCount: z.number(),
    videoCount: z.number(),
    missingMedia: z.number(),
    tags: z.array(z.string()),
    earliest: z.string().nullable(),
    latest: z.string().nullable(),
  }),
  notes: z.array(FlomoPreviewNoteSchema),
  warnings: z.array(z.string()),
})
export type FlomoPreview = z.infer<typeof FlomoPreviewSchema>

export const FlomoJobStatusSchema = z.enum(['running', 'done', 'failed', 'cancelled'])
export type FlomoJobStatus = z.infer<typeof FlomoJobStatusSchema>

export const FlomoJobErrorSchema = z.object({
  index: z.number(),
  timestamp: z.string(),
  message: z.string(),
})
export type FlomoJobError = z.infer<typeof FlomoJobErrorSchema>

export const FlomoJobSchema = z.object({
  id: z.string(),
  instanceId: z.string(),
  status: FlomoJobStatusSchema,
  total: z.number(),
  processed: z.number(),
  created: z.number(),
  skipped: z.number(),
  failed: z.number(),
  errors: z.array(FlomoJobErrorSchema),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  /** 已用毫秒数（运行中实时增长，结束后固定） */
  elapsedMs: z.number(),
  /** 已完成的 HTTP 请求数（创建 memo + 上传附件，不含重试） */
  requestCount: z.number(),
  /** HTTP 重试次数 */
  retryCount: z.number(),
  /** 当前平均每请求耗时（ms），无数据时为 null */
  avgRequestMs: z.number().nullable(),
  /** 每分钟完成笔记数，无数据时为 null */
  ratePerMinute: z.number().nullable(),
  /** 预计剩余毫秒数，无法估算时为 null */
  etaMs: z.number().nullable(),
  /** 结构化日志文件路径（相对主目录）；未启用时为 null */
  logFile: z.string().nullable(),
})
export type FlomoJob = z.infer<typeof FlomoJobSchema>
