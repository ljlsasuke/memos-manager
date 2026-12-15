import type { contract } from '@memos-manager/shared/contract'
import type { ContractRouterClient } from '@orpc/contract'

import { createORPCClient } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'

// 同源部署时 BASE 为空；把前端放到别的域时用 VITE_API_BASE 指向后端
const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? ''
const origin = BASE || (typeof location !== 'undefined' ? location.origin : 'http://127.0.0.1:8099')

const link = new RPCLink({
  url: `${origin.replace(/\/+$/, '')}/rpc`,
})

/** 强类型 oRPC 客户端，类型只来自共享 contract，不依赖服务端实现 */
export const orpc: ContractRouterClient<typeof contract> = createORPCClient(link)
