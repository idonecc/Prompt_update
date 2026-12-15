# Prompt_update

把一句需求整理成可以执行、可以验收的任务。可在终端单独生成提示词，也可让编程助手收到任务时自动梳理目标、限制和验证步骤。

**Node.js 20+ · 运行时零第三方依赖 · 无需单独的 API Key · 11 款工具**

[工具适配表](docs/clients.md) · [直接下载技能](skills/prompt-update/SKILL.md) · [验证记录](docs/verification.md) · [更新记录](CHANGELOG.md)

## 让 AI 帮你安装

直接把 [INSTALL.md](INSTALL.md) 发给 AI 编程助手，或复制下面这句话。无需预先填写工具名称。助手会根据当前工具的能力选择接入方式，未列出的工具也可以参考已有案例适配。

```text
请读取 https://raw.githubusercontent.com/idonecc/Prompt_update/main/INSTALL.md ，按文件要求为当前工具安装并验证 Prompt_update。
```

这份安装提示词选用 `full` 完整展示模式。手动运行 CLI 时，默认模式为 `summary`。

## 先试一句

```sh
git clone https://github.com/idonecc/Prompt_update.git
cd Prompt_update
node cli.mjs render "导出的 Excel 中文乱码，只修复导出，不改数据库"
```

`render` 将原需求放进独立的目标段，并按任务补充角色、范围、交付格式和验收方式。上例会选用故障排查流程，要求用同一输入对比修复前后结果，再检查相邻的正常场景。它使用本机模板，无需联网。想在聊天中使用时，将结果粘贴到对话框即可。

| 输入 | 自动钩子行为 |
| --- | --- |
| 帮我做个登录页，手机也能用 | 指导助手先核对项目，再实现并测试 |
| 报错了 | 保留上一轮目标，检查现象与复现条件 |
| 帮我把这段需求优化成提示词 | 要求交付完整、可复制的提示词 |
| 继续、好的、/help | 放行，不附加上下文 |

## 在项目中启用

以下以 Codex 为例。把引号中的路径换成**要使用它的项目目录**。先预览，再安装并验证。

```sh
node cli.mjs install codex --project "../my-project" --dry-run
node cli.mjs install codex --project "../my-project"
node cli.mjs doctor codex --project "../my-project"
```

在目标项目中新开会话，根据客户端提示检查并信任钩子。想看到三段式效果，可运行下面的命令，再输入「帮我排查导出乱码，先给复现方法」。

```sh
node cli.mjs install codex --project "../my-project" --mode full
```

| 显示选项 | 表现 |
| --- | --- |
| `--mode summary` | 默认。简短确认或直接执行，要求提示词时交付完整成稿 |
| `--mode full` | 首次回复展示原始输入、优化后的理解和完整提示词，之后继续执行 |
| `--mode rendered` | 同 full 的三段式，但完整提示词直接渲染（不放代码块、无 XML 标签），紧凑排版：每个小标题单独一行，内容紧接下一行，只在不同部分之间空行 |
| `--mode quiet` | 直接给结果，省略优化说明 |
| `--compact` / `--expanded` | 减少或恢复指导文本长度，与展示方式分别控制 |

重复安装可更新同一份配置，省略的选项保持原值。最终显示由客户端、模型和用户明确要求共同决定。已配置其他提示词钩子时建议先检查冲突。

## 选对入口

| 工具 | 命令中的工具名 | 默认接入 |
| --- | --- | --- |
| Codex、Claude Code、CodeBuddy、Qoder | `codex`、`claude`、`codebuddy`、`qoder` | 提交时运行命令钩子 |
| ZCode | `zcode` | 提交时运行进程钩子 |
| DeepSeek Harness、MiniMax Code | `dsh`、`minimax` | 共用项目 AGENTS.md 中的一段指令 |
| Antigravity | `antigravity` | 常驻项目规则，另提供可移植插件 |
| Cursor、Grok Build 终端 | `cursor`、`grok` | 各自的规则文件 |
| WorkBuddy | `workbuddy` | 按需调用的技能，支持本地导入 |

`node cli.mjs list` 列出各工具的项目和全局路径。支持全局接入时可用 `--global` 替代 `--project "目录"`。先选一种作用范围。仅有聊天界面的客户端可以使用 `render`，或将 `node cli.mjs rule grok` 的正文放进自定义指令。

**选择适合自己的方式**。钩子会运行本地过滤逻辑，规则只给模型提供指导，技能由用户或模型调用。三者不会自动获得额外权限。详见[各客户端安装和限制](docs/clients.md)。

## 查看、更新与撤销

```sh
node cli.mjs preview "报错了" --mode full
node cli.mjs preview "继续"
node --test
node cli.mjs uninstall codex --project "../my-project" --dry-run
node cli.mjs uninstall codex --project "../my-project"
```

- 更新源码前先检查变更。更新后对目标重新执行 `install` 和 `doctor`。命令钩子引用本仓库的绝对路径，移动仓库后需重新安装。不要把含本机绝对路径的配置提交给团队。
- 钩子配置须为标准 JSON。安装器保留原有条目，在本机用户目录 `~/.prompt-update/state/` 保存原始内容和校验值。备份可能含原有私密配置，请勿分享。卸载时恢复原文，安装器新建的文件移入目标目录的 `_to_delete/`，原记录改名留存。
- 手工改过目标文件后，更新和卸载会停止。请根据提示在本机比对原件与现件，保留后续修改并只移除本工具的条目。不要用旧备份直接覆盖新改动。
- 钩子不联网、不写对话日志，也不把用户输入再次复制进补充上下文。宿主仍按自身设置处理原始消息，附加指令会占用上下文。离线 `render` 会将输入输出到终端，敏感内容不要直接作为命令行参数。
- 维护模板见 [policy.json](prompts/policy.json)。要制作 WorkBuddy 技能和三种插件，在空的新目录运行 `node src/bundle.mjs ./dist`。生成的入口分别位于 `dist/prompt-update*`，分发时保留各自内部目录结构。
