import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

export interface FlomoLedgerData {
  version: 1
  /** instanceId → 指纹 → memoName */
  instances: Record<string, Record<string, string>>
}

/** flomo 导入需要跨重启保存的本地数据：实例 token、去重账本 */
export class FlomoStore {
  readonly tokensFile: string
  readonly ledgerFile: string
  private tokens: Record<string, string> | undefined
  private ledger: FlomoLedgerData | undefined
  private writeQueue: Promise<void> = Promise.resolve()

  constructor(homeDir: string) {
    this.tokensFile = join(homeDir, 'flomo-tokens.json')
    this.ledgerFile = join(homeDir, 'flomo-imports.json')
  }

  private queueWrite(file: string, data: unknown): Promise<void> {
    const task = this.writeQueue.then(async () => {
      await mkdir(dirname(file), { recursive: true })
      const tmp = `${file}.${process.pid}.tmp`
      await writeFile(tmp, JSON.stringify(data, null, 2), 'utf8')
      await rename(tmp, file)
      return undefined
    })
    this.writeQueue = task.catch(() => {
      /* 单次写盘失败不影响后续排队任务 */
      return undefined
    })
    return task
  }

  private async loadTokens(): Promise<Record<string, string>> {
    if (this.tokens) return this.tokens
    if (!existsSync(this.tokensFile)) {
      this.tokens = {}
      return this.tokens
    }
    try {
      const raw = JSON.parse(await readFile(this.tokensFile, 'utf8')) as Record<string, unknown>
      const tokens: Record<string, string> = {}
      for (const [id, value] of Object.entries(raw)) {
        if (typeof value === 'string' && value) tokens[id] = value
      }
      this.tokens = tokens
    } catch {
      this.tokens = {}
    }
    return this.tokens
  }

  async getToken(instanceId: string): Promise<string | null> {
    const tokens = await this.loadTokens()
    return tokens[instanceId] ?? null
  }

  async hasToken(instanceId: string): Promise<boolean> {
    return Boolean(await this.getToken(instanceId))
  }

  async setToken(instanceId: string, token: string | null): Promise<void> {
    const tokens = await this.loadTokens()
    if (token) tokens[instanceId] = token
    else delete tokens[instanceId]
    await this.queueWrite(this.tokensFile, tokens)
  }

  private async loadLedger(): Promise<FlomoLedgerData> {
    if (this.ledger) return this.ledger
    if (!existsSync(this.ledgerFile)) {
      this.ledger = { version: 1, instances: {} }
      return this.ledger
    }
    try {
      const raw = JSON.parse(await readFile(this.ledgerFile, 'utf8')) as Partial<FlomoLedgerData>
      const instances: Record<string, Record<string, string>> = {}
      if (raw.instances && typeof raw.instances === 'object') {
        for (const [instanceId, entries] of Object.entries(raw.instances)) {
          if (!entries || typeof entries !== 'object') continue
          const clean: Record<string, string> = {}
          for (const [fingerprint, memoName] of Object.entries(entries)) {
            if (typeof memoName === 'string' && memoName) clean[fingerprint] = memoName
          }
          instances[instanceId] = clean
        }
      }
      this.ledger = { version: 1, instances }
    } catch {
      this.ledger = { version: 1, instances: {} }
    }
    return this.ledger
  }

  async isImported(instanceId: string, fingerprint: string): Promise<boolean> {
    const ledger = await this.loadLedger()
    return Boolean(ledger.instances[instanceId]?.[fingerprint])
  }

  async getImportedMemo(instanceId: string, fingerprint: string): Promise<string | null> {
    const ledger = await this.loadLedger()
    return ledger.instances[instanceId]?.[fingerprint] ?? null
  }

  async recordImport(instanceId: string, fingerprint: string, memoName: string): Promise<void> {
    const ledger = await this.loadLedger()
    const entries = (ledger.instances[instanceId] ??= {})
    entries[fingerprint] = memoName
    await this.queueWrite(this.ledgerFile, ledger)
  }

  /**
   * 实例被删除：清掉该实例的 token 与去重账本。
   * 存储实现（当前是 JSON 文件，将来可能换 SQLite）只体现在这里，调用方不感知。
   */
  async forgetInstance(instanceId: string): Promise<void> {
    const tokens = await this.loadTokens()
    if (tokens[instanceId]) {
      delete tokens[instanceId]
      await this.queueWrite(this.tokensFile, tokens)
    }
    const ledger = await this.loadLedger()
    if (ledger.instances[instanceId]) {
      delete ledger.instances[instanceId]
      await this.queueWrite(this.ledgerFile, ledger)
    }
  }
}
