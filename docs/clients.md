# 客户端适配指南

在仓库根目录运行 `node cli.mjs install <工具名> --project "项目路径"`。可以先加 `--dry-run` 确认目标路径。安装后把 `install` 换成 `doctor` 即可检查。仅修改已选择的目标，不会扫描其他客户端。

## 接入方式

| 工具 | 项目内位置 | 客户端操作与参考 |
| --- | --- | --- |
| Codex | `.codex/hooks.json` | 重新打开受信任的项目，检查 `/hooks` 中的 UserPromptSubmit。未信任时不会执行。[钩子说明](https://developers.openai.com/codex/hooks/) |
| Claude Code | `.claude/settings.json` | 重新打开项目，在 `/hooks` 中确认已加载。使用本地 CLI 时请确保 Node 在 PATH 中。[事件协议](https://code.claude.com/docs/en/hooks) |
| CodeBuddy | `.codebuddy/settings.json` | 新开对话，检查提交钩子。使用 CodeBuddy 配置的 WorkBuddy Code IDE 也选此入口。[配置说明](https://www.codebuddy.cn/docs/ide/Features/Hooks) |
| Qoder | `.qoder/settings.json` | 适用于声明支持提交事件的 Qoder 版本，在项目设置中查看钩子。[配置说明](https://docs.qoder.com/extensions/hooks) |
| ZCode | `.zcode/config.json` | 使用 hooks.events 和 process 类型。进入设置审核工作区钩子。已有钩子被关闭时，安装器不会代为开启。[审核规则](https://zcode.z.ai/en/docs/hooks) |
| DeepSeek Harness | `AGENTS.md` | 默认使用项目指令，启动新会话。自定义 profile 须加载项目指令组件。[项目指令](https://github.com/deepseek-ai/deepseek-harness/tree/master/packages/context/agent-instructions) |
| MiniMax Code | `AGENTS.md` | 在项目根目录启动 mcode。与 dsh 共用同一个受管段落，任意一方的更新或撤销都会影响另一方。[项目说明](https://github.com/MiniMax-AI/minimax-code) |
| Antigravity | `.agents/rules/prompt-update.md` | 使用 always_on 规则。需要脚本过滤时可改用下方插件，避免两者叠加。[规则说明](https://antigravity.google/docs/rules/) |
| Cursor | `.cursor/rules/prompt-update.mdc` | Agents 窗口使用 alwaysApply 项目规则，在 Rules 界面查看。[项目规则](https://cursor.com/docs/context/rules) |
| Grok | `.grok/rules/prompt-update.md` | 面向 Grok Build 终端。Agents 窗口可使用 cursor 入口，网页聊天请用 render。[两个界面的区别](https://cursor.com/docs/context/rules) |
| WorkBuddy | `.workbuddy/skills/prompt-update/SKILL.md` | 从技能列表选择 prompt-update。优先使用下方本地导入流程，桌面版本之间目录可能不同。[技能导入](https://www.workbuddy.ai/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Skills) |

### WorkBuddy 桌面版

在「技能 → 添加技能 → 上传技能」选择技能包。自行制作时，将 `skills/prompt-update/` 目录压缩为 ZIP，保留目录和 SKILL.md 文件。导入后在新对话中选择技能并输入「把这段话整理为可以交给同事的提示词」。使用 `.workbuddy-ai` 目录的版本可试用 `workbuddy-ai` 入口。直接写入目录后若未发现技能，请使用客户端导入。无需同时安装多份。

### 原生插件包

在本仓库中运行 `node src/bundle.mjs ./dist`，目标子目录必须尚不存在。插件通过宿主管理，与 CLI 安装器独立。已选插件时无需另装同一客户端的钩子。卸载插件请用客户端的插件管理功能。

```sh
agy plugin validate dist/prompt-update-antigravity --strict
claude plugin validate dist/prompt-update-claude --strict
codebuddy plugin validate dist/prompt-update-codebuddy
```

- Antigravity 的[可移植插件](https://antigravity.google/docs/build-plugins/)需要启用 Agent Plugins 1.1。支持时可运行 `agy plugin install ./dist/prompt-update-antigravity`。插件使用独立的 additional_context 字段。常规工作区钩子不能直接套用这个插件文件。
- Claude Code 和 [CodeBuddy](https://www.codebuddy.cn/docs/cli/plugins-reference) 可用各自的 `--plugin-dir` 指向生成的插件目录进行会话级试用。压缩前请确认保留了隐藏的插件清单目录。
- DeepSeek Harness 如果已有[兼容钩子的桥接组件](https://github.com/deepseek-ai/deepseek-harness/tree/master/packages/experimental/hooks-codex)，可单独选择 codex 安装目标，并把组件的 configPath 指向生成的文件。该选项取决于 profile，不自动安装桥接组件。

## 常见情况

1. **只想拿到一份提示词**。使用 `node cli.mjs render` 并从标准输入传入要求，或在聊天中明确说“只输出提示词，不执行任务”。
2. **想安装到所有项目**。先运行 `node cli.mjs list`。仅当对应工具有全局路径时，才使用 `--global`。自定义 CODEX_HOME 或 DSH_HOME 建议按项目安装。
3. **没有看到三段式**。检查是否指定 `--mode full`、是否已经重开会话，以及客户端是否完成了审核。默认 summary 允许直接给结果。
4. **验证返回空对象**。纯确认、常见内置命令、空消息、非用户末条、非提交事件、无效 JSON 或超过 1 MiB 的事件都会放行。使用真实任务重新测试。规则与 Skill 只依赖模型理解，不会运行脚本分类器。
5. **已有全局规则**。AGENTS.md 可能被多个工具读取。需要避免交叉影响时，使用独立的项目或单独的技能，避免同时添加强制展示的规则和钩子。
