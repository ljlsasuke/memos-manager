import { oc } from '@orpc/contract'
import * as z from 'zod'

import {
  DataDirCheckSchema,
  DirListingSchema,
  FlomoJobSchema,
  FreePortResultSchema,
  InstanceFieldsSchema,
  InstanceViewSchema,
  LogsResultSchema,
  OkResultSchema,
  SystemInfoSchema,
  VerifyResultSchema,
} from './schemas'

const IdInputSchema = z.object({ id: z.string() })

/** 前后端共享的 API 契约 */
export const contract = {
  system: {
    get: oc.output(SystemInfoSchema),
    updateConfig: oc
      .input(
        z.object({
          memosExe: z.string(),
          /** 可选：仅当传入时更新；切换后需重启实例生效 */
          rateLimitDisabled: z.boolean().optional(),
        }),
      )
      .output(SystemInfoSchema),
    verifyExe: oc.input(z.object({ memosExe: z.string() })).output(VerifyResultSchema),
  },
  fs: {
    listDir: oc.input(z.object({ dir: z.string() })).output(DirListingSchema),
  },
  port: {
    free: oc.input(z.object({ from: z.number().optional() })).output(FreePortResultSchema),
  },
  instances: {
    list: oc.output(z.array(InstanceViewSchema)),
    create: oc.input(InstanceFieldsSchema).output(InstanceViewSchema),
    update: oc.input(z.object({ id: z.string(), patch: InstanceFieldsSchema })).output(InstanceViewSchema),
    remove: oc.input(z.object({ id: z.string(), deleteData: z.boolean().optional() })).output(OkResultSchema),
    start: oc.input(IdInputSchema).output(InstanceViewSchema),
    stop: oc.input(IdInputSchema).output(InstanceViewSchema),
    logs: oc.input(z.object({ id: z.string(), lines: z.number().optional() })).output(LogsResultSchema),
    /** 不落盘，只检查数据目录是否可用（表单选完目录后实时调用） */
    checkDataDir: oc
      .input(z.object({ dataDir: z.string(), instanceId: z.string().nullable().optional() }))
      .output(DataDirCheckSchema),
  },
  flomo: {
    tokenStatus: oc.input(z.object({ instanceId: z.string() })).output(z.object({ hasToken: z.boolean() })),
    startImport: oc
      .input(
        z.object({
          sessionId: z.string(),
          instanceId: z.string(),
          token: z.string().optional(),
          rememberToken: z.boolean().optional(),
          timezoneOffsetMinutes: z.number().optional(),
          skipDuplicates: z.boolean().optional(),
        }),
      )
      .output(z.object({ jobId: z.string() })),
    job: oc.input(IdInputSchema).output(FlomoJobSchema),
    currentJob: oc.output(FlomoJobSchema.nullable()),
    cancelJob: oc.input(IdInputSchema).output(OkResultSchema),
  },
}
