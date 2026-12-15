import { readFileSync } from 'node:fs';

export const policy = JSON.parse(readFileSync(new URL('../prompts/policy.json', import.meta.url), 'utf8'));
export const modes = ['summary', 'full', 'rendered', 'quiet'];

export function extract(event) {
  if (!event || typeof event !== 'object' || Array.isArray(event)) return '';
  for (const key of ['hook_event_name', 'hookEventName', 'event']) {
    if (Object.hasOwn(event, key) && event[key] !== 'UserPromptSubmit') return '';
  }
  if (event.is_internal || event.is_synthetic || event.isSynthetic || event.is_meta) return '';
  if (Object.hasOwn(event, 'prompt')) return typeof event.prompt === 'string' ? event.prompt : '';
  const last = Array.isArray(event.messages) && event.messages.at(-1);
  if (last?.role !== 'user') return '';
  if (typeof last.content === 'string') return last.content;
  if (!Array.isArray(last.content)) return '';
  return last.content.filter(b => ['text', 'input_text'].includes(b?.type) && typeof b.text === 'string')
    .map(b => b.text).join('\n');
}

const categories = [
  ['prompt', /(?:优化|改写|生成|写|整理|给我|展示|完善|调整).{0,12}(?:提示词|prompt)|(?:提示词|prompt).{0,8}(?:改写|润色|怎么写)|(?:write|improve|rewrite|generate) .{0,20}prompt/i],
  ['diagnose', /报错|出问题|有问题|不行|出错|坏了|崩了|不对|修复|故障|失败|打不开|卡住|没反应|看看|排查|异常|无效|白屏|\b(debug|fix|broken|crash|error|failed|fails)\b/i],
  ['review', /检查|审查|审核|评审|核对|审阅|核查|\b(review|audit)\b/i],
  ['research', /调研|搜集|比较|对比|研究|查找|分析|搜一下|\b(research|compare|analy[sz]e)\b/i],
  ['build', /实现|开发|功能|代码|编程|加个|登录|部署|接口|仓库|重构|脚本|适配|测试用例|\b(build|implement|refactor|deploy|code)\b/i],
  ['write', /写|改稿|润色|翻译|摘要|整理|总结|文案|报告|邮件|\b(write|translate|summarize|draft)\b/i]
];

export function classify(input) {
  const text = input.trim();
  if (!text || /^<(?:system-reminder|task-notification|local-command-stdout|command-name|tool_result|subagent_notification)\b/i.test(text)) return null;
  if (/^\/(?!meta-theory(?:\s|$)|prompt-update(?:\s|$))[\w:-]+(?:\s|$)/i.test(text)) return null;
  if (/^(?:行|好[的啊吧]?|是的?|否|对|可以|嗯+|确认|继续|收到|知道了|谢谢|不用了|测试(?:输入)?|你好|ok(?:ay)?|y|n|yes|no|thanks|continue|go ahead|hello|test)[。.!！,，\s]*$/i.test(text)) return null;
  for (const [name, pattern] of categories) if (pattern.test(text)) return name;
  return Array.from(text).length >= 5 || /帮我|查下|做个|改下|诊断|优化|提取|导出|画个|怎么|为何|为什么|[?？]/.test(text) ? 'general' : null;
}

export function guidance(kind, { mode, compact = false } = {}) {
  const { contract, method, delivery, rule, profiles } = policy;
  const details = kind ? profiles[kind].slice(1) : [];
  return [kind ? '' : rule, contract, compact ? '' : method,
    ...details, policy[modes.includes(mode) ? mode : 'summary'], delivery]
    .filter(Boolean).join('\n\n');
}

export function response(event, options = {}) {
  const kind = classify(extract(event));
  if (!kind) return {};
  // Never echo the prompt into a higher-priority context.
  const context = guidance(kind, options);
  return options.portable ? { additional_context: context } :
    { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: context } };
}

export function render(input) {
  const [role, scope, verify] = policy.profiles[classify(input) || 'general'];
  const escaped = input.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const parts = { role, goal: escaped, scope, instructions: policy.contract,
    output_format: policy.format, success_criteria: policy.acceptance, verification_plan: verify };
  return Object.entries(parts).map(([k,v]) => '<'+k+'>\n'+v+'\n</'+k+'>').join('\n\n');
}
