/** 业务错误：带 HTTP 语义的状态码，由 RPC 层映射成 ORPCError */
export class AppError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 409 = 400,
  ) {
    super(message)
    this.name = 'AppError'
  }
}
