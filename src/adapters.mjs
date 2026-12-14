import { fileURLToPath } from 'node:url';
import { guidance, policy, modes } from './engine.mjs';

export const targets = {
  codex: ['hook', '.codex/hooks.json', '.codex/hooks.json'],
  claude: ['hook', '.claude/settings.json', '.claude/settings.json'],
  codebuddy: ['hook', '.codebuddy/settings.json', '.codebuddy/settings.json'],
  qoder: ['hook', '.qoder/settings.json', '.qoder/settings.json'],
  zcode: ['process', '.zcode/config.json', '.zcode/cli/config.json'],
  workbuddy: ['skill', '.workbuddy/skills/prompt-update/SKILL.md', '.workbuddy/skills/prompt-update/SKILL.md'],
  'workbuddy-ai': ['skill', '.workbuddy-ai/skills/prompt-update/SKILL.md', '.workbuddy-ai/skills/prompt-update/SKILL.md'],
  dsh: ['instructions', 'AGENTS.md', '.dsh/AGENTS.md'],
  minimax: ['instructions', 'AGENTS.md'],
  antigravity: ['rule', '.agents/rules/prompt-update.md', '.gemini/config/rules/prompt-update.md'],
  grok: ['rule', '.grok/rules/prompt-update.md'],
  cursor: ['rule', '.cursor/rules/prompt-update.mdc']
};

export const hookPath = fileURLToPath(new URL('./hook.mjs', import.meta.url));
export function handler(type, options) {
  if (!modes.includes(options.mode)) throw Error('显示模式无效。');
  const args = [hookPath, '--mode=' + options.mode];
  if (options.compact) args.push('--compact');
  if (type === 'process') return { type, command: 'node', args, enabled: true, timeoutMs: 8000 };
  const path = hookPath.replaceAll('\\', '/');
  if (/["$`%\r\n!]/.test(path)) throw Error('请将仓库放在不含 shell 展开字符的目录。');
  return { type: 'command', command: 'node "' + path + '" ' + args.slice(1).join(' ') };
}

function section(obj, key) {
  if (!Object.hasOwn(obj, key)) obj[key] = {};
  const value = obj[key];
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('配置中 ' + key + ' 应为对象。');
  return value;
}

export function configure(type, original, options) {
  let config;
  try { config = original === null ? {} : JSON.parse(original.replace(/^\uFEFF/, '')); }
  catch { throw Error('仅接受标准 JSON，请先检查文件格式，原文件未改动。'); }
  if (!config || Array.isArray(config) || typeof config !== 'object') throw Error('配置根节点应为对象。');
  const hooks = section(config, 'hooks');
  let events = hooks;
  if (type === 'process') {
    if (Object.hasOwn(hooks,'enabled') && hooks.enabled !== true) throw Error('ZCode 钩子已禁用，请先检查已有配置。');
    events = section(hooks, 'events');
    if (!hooks.enabled && Object.keys(events).length) throw Error('请先在 ZCode 审核并启用已有钩子。');
    hooks.enabled = true;
  }
  if (!Object.hasOwn(events,'UserPromptSubmit')) events.UserPromptSubmit = [];
  const entries = events.UserPromptSubmit;
  if (!Array.isArray(entries)) throw Error('UserPromptSubmit 应为数组。');
  if (entries.some(e => JSON.stringify(e).includes(hookPath.replaceAll('\\','/')))) {
    throw Error('已有相同入口，请检查是否由其他安装管理。');
  }
  entries.push({ hooks: [handler(type, options)] });
  return JSON.stringify(config, null, 2) + '\n';
}

export function documentFor(id, options) {
  const type = targets[id][0];
  const head = {
    skill: 'name: prompt-update\ndescription: ' + policy.skill,
    cursor: 'description: Prompt_update\nalwaysApply: true',
    antigravity: 'trigger: always_on'
  }[type === 'skill' ? 'skill' : id];
  return (head ? '---\n' + head + '\n---\n\n' : '') + '# Prompt_update\n\n' + guidance(null, options) + '\n';
}

export function build(id, original, options) {
  const [type] = targets[id];
  if (['hook', 'process'].includes(type)) return configure(type, original, options);
  const body = documentFor(id, options);
  if (type === 'instructions') {
    if (original?.includes('<!-- prompt-update:')) throw Error('检测到已有受管段落，请先核对安装来源。');
    return (original ? original + '\n\n' : '') + '<!-- prompt-update:start -->\n' +
      body + '<!-- prompt-update:end -->\n';
  }
  if (original !== null) throw Error('该文件已有内容，未覆盖。');
  return body;
}
