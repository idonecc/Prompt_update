import { readFileSync } from 'node:fs';
import { modes, render, response } from './src/engine.mjs';
import { targets, documentFor } from './src/adapters.mjs';
import { manage } from './src/manage.mjs';

const help = `Prompt_update
  node cli.mjs list
  node cli.mjs render [文本]                      无参数时读取标准输入
  node cli.mjs preview [文本] [--mode full] [--compact]
  node cli.mjs rule <工具> [--mode summary|full|rendered|quiet]
  node cli.mjs install <工具> --project <目录> [--dry-run] [--mode full|rendered] [--compact|--expanded]
  node cli.mjs doctor <工具> --project <目录>
  node cli.mjs uninstall <工具> --project <目录> [--dry-run]
支持全局安装的工具可用 --global 替换 --project <目录>。安装前请先预览。`;

function parse(args) {
  const options = {};
  const values = [];
  for (let i=0; i<args.length; i++) {
    const item = args[i];
    if (item === '--') { values.push(...args.slice(i+1)); break; }
    if (item === '--mode' || item === '--project') {
      const value = args[++i];
      if (!value || value.startsWith('--') || Object.hasOwn(options,item.slice(2))) throw Error('参数错误 ' + item);
      options[item.slice(2)] = value;
    } else if (item === '--global') options.global = true;
    else if (item === '--dry-run') options.dryRun = true;
    else if (item === '--compact' || item === '--expanded') options.compact = item === '--compact';
    else if (item.startsWith('--')) throw Error('未知参数 ' + item);
    else values.push(item);
  }
  if (options.mode && !modes.includes(options.mode)) throw Error('可选模式 summary / full / rendered / quiet');
  return {options, values};
}

function main([action, ...args]) {
  if (!action || ['--help','help','-h'].includes(action)) return help;
  if (action === 'list') return Object.entries(targets).map(([id,[type,project,global]]) =>
    [id,type,project,global ? '~/' + global : '仅项目'].join('\t')).join('\n');
  const {options, values} = parse(args);
  if (['render','preview'].includes(action)) {
    const prompt = values.length ? values.join(' ') : readFileSync(0,'utf8');
    if (!prompt.trim()) throw Error('需要非空输入。');
    return action === 'render' ? render(prompt) : response({prompt},options);
  }
  const aliases = new Map([['deepseek-harness','dsh'], ['claude-code','claude'], ['minimax-code','minimax']]);
  const slug = values[0]?.toLowerCase().replaceAll(' ', '-');
  const id = aliases.get(slug) || slug;
  if (values.length !== 1 || !Object.hasOwn(targets,id)) throw Error('请选择一个工具。运行 node cli.mjs list 查看。');
  if (action === 'rule') return documentFor(id, options);
  if (!['install','doctor','uninstall'].includes(action)) throw Error('未知操作。');
  if (!!options.project === !!options.global) throw Error('请选择 --project <目录> 或 --global。');
  return manage(action,id,options);
}

try {
  const output = main(process.argv.slice(2));
  console.log(typeof output === 'string' ? output : JSON.stringify(output,null,2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
