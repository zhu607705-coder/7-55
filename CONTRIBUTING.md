# 参与开发

共创平台的开发目录和命令见 [`platform/README.md`](platform/README.md)，规则见
[`platform/AGENTS.md`](platform/AGENTS.md)。平台改动运行 `cd platform && npm run validate`；
持久化改动还需运行真实 PostgreSQL 集成测试。下文游戏构建与章节验证要求只适用于游戏改动。
平台与游戏混合改动分别验证；所有提交仍须遵守根 `AGENTS.md` 的范围确认规则。

本项目由 4 名协作者共同维护。完整规则见
[版本管理规范](docs/VERSION_MANAGEMENT.md)。
涉及状态写入、跨模块依赖或正式发布边界的改动，先查阅 [架构与开发规范](docs/ARCHITECTURE.md)。

Godot 正式基线保留在 `main`，引擎与同版 Web 模板为 4.7.1。需要上线的改动以 `dev` 为目标；试作和独立样片以 `explore` 为目标。已交付的运行时和存档边界见 [AGENTS.md](AGENTS.md)。

## 开始工作

先读[分支与合并规则](docs/VERSION_MANAGEMENT.md)，确认工作区、目标线与验收方式，再用 `git status --short --branch --untracked-files=all` 看现场。在正在演示或有他人改动的目录，不直接切分支。只改文档或校园独立样片时，不需要为此安装整个游戏的依赖。

每位成员只使用自己的 GitHub 账号和本地克隆，不共享账号、令牌或 `.git`
目录，也不通过复制整个项目文件夹来传递版本。

## 提交前

```bash
npm run validate:release
```

该命令用于保留 Web 源码、构建和共享输入的交付。原生专属改动按下文运行原生与实际 Godot Web 验证，不重复构建未改动的 React/Phaser 交付物。CI 编排改动运行对应脚本测试和工作流；未知游戏路径仍按保守范围验证。

`validate:release` 只执行一次 TypeScript 类型检查，随后使用 unchecked 构建入口生成生产包和单文件，避免在同一验证批次重复运行 `tsc --noEmit`。

行为级验证、仓库契约、浏览器启动检查和扩展内容审计的边界见
[测试策略](docs/TESTING.md)。新增验证器时，需要明确它属于日常阻断、手动扩展审计或发布级端到端验证。

旧 `godot/` 与 `src/integrations/godot/` 混合运行时仍不得恢复。
当前 `godot_native/` 使用 Godot 4.7.1；原生和真正的 Godot Web 导出需各自验收。
上述 npm 命令用于保留 Web 源码验证，不代替 Godot Web；原生变更按 `godot_native/README.md` 运行同步、
导入/启动/原生测试及相关源模型差分。共享源数据或控制器变更需要两侧相关验证。
文档修订核对链接、差异和规范一致性即可，不能把文档检查写成游戏验收。

GitHub Actions 和当前已配置的本地检查执行各自登记的项目；新增验证器后，应同步更新
测试策略、本文档和对应 Web 或原生工作流。
失败分类、单任务重跑和合并边界按[实用规则](docs/TESTING.md#practical-change-retry-and-merge-rules)执行；不要用重复全量重跑代替定位失败。

提交信息采用：

```text
<type>(<scope>): <简短说明>
```

常用 `type`：`feat`、`fix`、`docs`、`refactor`、`test`、`chore`。

## 提交与合并

先取回目标远端，分别列出工作区改动、本地领先和远端领先。由用户确认文件或提交、目标及操作，再执行这批写入。正式候选须通过只含选定改动的 PR 进入 `main`；不要直接推正式线，也不要把整条探索线合进去。具体步骤和旧分支恢复要求见[版本管理规范](docs/VERSION_MANAGEMENT.md)。
