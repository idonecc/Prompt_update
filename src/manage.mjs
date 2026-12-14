import { lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync, realpathSync, chmodSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { build, targets } from './adapters.mjs';

const digest = s => createHash('sha256').update(s).digest('hex');
function inspect(root, child) {
  let path = root;
  for (const part of child.split('/')) {
    path = join(path, part);
    const st = lstatSync(path, { throwIfNoEntry: false });
    if (st?.isSymbolicLink()) throw Error('拒绝通过符号链接操作 ' + path);
  }
  const st = lstatSync(path, { throwIfNoEntry: false });
  if (!st) return null;
  if (!st.isFile() || st.nlink > 1 || st.size > 8 * 1024 * 1024) throw Error('文件类型、链接数或大小不支持。');
  const bytes = readFileSync(path);
  const content = bytes.toString('utf8');
  if (!bytes.equals(Buffer.from(content))) throw Error('需要 UTF-8 文件。');
  return content;
}

function atomic(file, data, old) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const tmp = file + '.tmp-' + randomUUID();
  writeFileSync(tmp, data, { flag: 'wx', mode: 0o600 });
  if (old !== null) {
    const st = lstatSync(file);
    if (!st.isFile() || st.nlink !== 1 || readFileSync(file,'utf8') !== old) throw Error('检测到并发修改。');
    chmodSync(tmp, st.mode & 0o777);
  } else if (lstatSync(file, { throwIfNoEntry: false })) throw Error('目标已由其他进程创建。');
  renameSync(tmp, file);
}

function probe(id, config) {
  const type = targets[id][0];
  if (!['hook','process'].includes(type)) return '文档与安装记录一致，客户端加载需在新会话确认';
  const { hooks } = JSON.parse(config);
  const h = (type === 'process' ? hooks.events : hooks).UserPromptSubmit.at(-1).hooks[0];
  const cmd = h.command;
  for (const [prompt, active] of [['报错了', true], ['继续', false]]) {
    const result = spawnSync(cmd, h.args || [], {
      input: JSON.stringify({hook_event_name:'UserPromptSubmit', prompt}), encoding:'utf8',
      shell: type === 'hook', timeout: 5000
    });
    if (result.status !== 0) throw Error('本地钩子启动失败，请检查 Node 和路径。');
    const reply = JSON.parse(result.stdout);
    if (active ? !reply.hookSpecificOutput?.additionalContext : Object.keys(reply).length) throw Error('钩子返回异常。');
  }
  return '已运行提交和跳过样例，客户端授权需另行确认';
}

export function manage(action, id, options) {
  if (!Object.hasOwn(targets,id)) throw Error('未知工具，请运行 list。');
  const home = realpathSync(homedir());
  const root = options.global ? home : realpathSync(resolve(options.project));
  const name = targets[id][options.global ? 2 : 1];
  if (!name) throw Error('该适配器仅支持 --project。');
  const isCustom = (value, folder) => value && ![join(home,folder),resolve(homedir(),folder)].includes(resolve(value));
  if (options.global && ((id === 'codex' && isCustom(process.env.CODEX_HOME,'.codex')) ||
    (id === 'dsh' && isCustom(process.env.DSH_HOME,'.dsh')))) {
    throw Error('检测到自定义主目录，请用 --project 指向工作区或手动合并。');
  }
  const file = join(root, name);
  const stateName = '.prompt-update/state/' + digest(file) + '.json';
  const stateFile = join(home, stateName);
  const existing = inspect(root, name);
  const saved = inspect(home, stateName);
  const state = saved === null ? null : JSON.parse(saved);
  if (state && (existing === null || digest(existing) !== state.after || state.file !== file)) {
    throw Error('目标已被手动修改，已停止以保留改动。对照本机备份 ' + stateFile);
  }
  const original = state ? state.before : existing;
  if (action === 'doctor') {
    if (!state) throw Error('未找到此目标的安装记录。');
    // Execute only commands reproduced locally, never untrusted configuration text.
    if (build(id, original, state.options) !== existing) throw Error('安装内容与本版本不符，请重新 install。');
    return {file, options:state.options, result:probe(id, existing)};
  }
  const report = {file, dryRun:options.dryRun};
  if (action === 'uninstall') {
    if (!state) return {...report, result:'未安装'};
    if (!options.dryRun) {
      if (original === null) {
        const folder = '_to_delete/prompt-update-' + randomUUID();
        inspect(root, folder);
        mkdirSync(join(root,folder), {recursive:true,mode:0o700});
        report.archived = join(root,folder,name.split('/').at(-1));
        renameSync(file,report.archived);
      } else atomic(file,original,existing);
      renameSync(stateFile,stateFile+'.retired-'+randomUUID());
    }
    return {...report,result:original === null ? '移出生成文件' : '还原安装前内容'};
  }
  const settings = { mode:options.mode ?? state?.options.mode ?? 'summary',
    compact:options.compact ?? state?.options.compact ?? false };
  const updated = build(id, original, settings);
  if (updated === existing) return {...report,result:'无需改动'};
  if (!options.dryRun) {
    const record = {file, before:original, after:digest(updated), options:settings};
    atomic(stateFile, JSON.stringify(record), saved);
    try { atomic(file, updated, existing); }
    catch (error) {
      if (saved === null) renameSync(stateFile, stateFile+'.failed-'+randomUUID());
      else atomic(stateFile,saved,JSON.stringify(record));
      throw error;
    }
  }
  return {...report, settings, result:state ? '更新' : existing === null ? '创建' : '合并'};
}
