# AGENTS.md — AI 协作约定

本文件面向在本仓库工作的 AI 助手。以下规则为硬性约束，任何情况下优先级高于 AI 自身的判断。

## Git 提交规则

### 1. 禁止擅自 commit

- 只有用户给出**明确指令**（如"提交改动"、"commit 一下"）时才执行 commit。
- commit 之前必须按从轻到重的顺序运行 fmt、lint、typecheck、build、test 并确认全部通过：

  ```
  bun run fmt
  bun run lint
  bun run typecheck
  bun run build
  bun run test
  ```

  检查失败时禁止提交，先修复。

- commit 信息格式为 `<type>: <中文描述为什么>`，`type` 使用 `feat` / `fix` / `chore` / `refactor` 等，例如 `feat: 支持目录树懒加载`，描述重点写"为什么"而不是罗列改了什么文件。
- **内容类请求 ≠ 提交授权**：用户说"记录一下"、"写进文档"、"放到 README"时，
  只修改工作区并汇报"已就绪待提交"，不执行 commit。
- **commit 永远单独执行**：不得把 git commit 拼在修改/构建命令的链式尾部
  （`编辑 && commit` 这种模式禁止）——链式提交曾导致失败状态被吞、
  内容错配、未经确认的提交连续发生。

### 2. 禁止主动 push

- 任何情况下 AI 都不得主动 push 到远程分支。
- 用户要求 push 时，AI 只把对应的 push 命令告诉用户，由用户自己执行。

### 3. 破坏性 git 操作必须先告知风险

以下操作在执行前，必须向用户说明：会丢弃/影响哪些提交、哪些文件改动将无法恢复：

- `git reset`（尤其是 `--hard`）
- `git checkout --` / `git restore`（丢弃工作区改动）
- `git rm`、`git clean`
- 清空暂存区、删除分支、删除 tag
- 任何改写历史的行为（rebase / filter-branch / amend 已推送的提交）

用户明确表示接受后才可以执行。

## 检查命令约定

- `bun run fmt`、`bun run lint`、`bun run typecheck`、`bun run build`、`bun run test` 这些检查操作都不要擅自自动执行，除非用户明确要求，或即将进行 commit（此时按上方 Git 提交规则按从轻到重顺序执行：fmt → lint → typecheck → build → test）。

## 工作流约定

- 设计类改动先与用户讨论一致，再写代码；写完经用户验收，再等用户指示提交。
