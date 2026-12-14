import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { targets } from '../src/adapters.mjs';

const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
function fixture(id,global=false) {
  const home=mkdtempSync(join(tmpdir(),'prompt-update-'));
  const project=join(home,'project 测试');
  mkdirSync(project);
  writeFileSync(join(project,'package.json'),'{"type":"module"}');
  const location=global ? ['--global'] : ['--project',project];
  const path=join(global ? home : project,targets[id][global ? 2 : 1]);
  const env={PATH:process.env.PATH,HOME:home,USERPROFILE:home,CODEX_HOME:join(home,'.codex'),DSH_HOME:join(home,'.dsh')};
  function run(action,...args) {
    return spawnSync(process.execPath,[cli,action,id,...location,...args],{env,encoding:'utf8',cwd:project,timeout:8000});
  }
  function ok(...args) {
    const r=run(...args);
    assert.equal(r.status,0,r.stderr);
    return JSON.parse(r.stdout);
  }
  return {home,project,path,ok,run,read:()=>readFileSync(path,'utf8')};
}
for (const [id,[type,,globalPath]] of Object.entries(targets)) {
  test(id + ' 项目安装、复装、切换模式、验证、卸载',()=>{
    const f=fixture(id);
    f.ok('install','--dry-run');
    assert.ok(!existsSync(f.path));
    f.ok('install');
    const initial=f.read();
    f.ok('install');
    assert.equal(f.read(),initial);
    f.ok('install','--mode','full','--compact');
    const cur=f.read();
    assert.notEqual(cur,initial);
    if (type==='hook') assert.equal(JSON.parse(cur).hooks.UserPromptSubmit.length,1);
    if (id==='zcode') assert.equal(JSON.parse(cur).hooks.events.UserPromptSubmit[0].hooks[0].type,'process');
    if (id==='antigravity') assert.match(cur,/trigger: always_on/);
    if (id==='cursor') assert.match(cur,/alwaysApply: true/);
    if (type==='skill') assert.match(cur,/^---\nname: prompt-update\ndescription: .+\n---/);
    assert.equal(f.ok('doctor').options.mode,'full');
    f.ok('uninstall','--dry-run');
    assert.equal(f.read(),cur);
    const report=f.ok('uninstall');
    assert.ok(!existsSync(f.path));
    assert.equal(readFileSync(report.archived,'utf8'),cur);
    f.ok('uninstall');
  });
  if (globalPath) test(id+' 隔离全局安装',()=>{
    const f=fixture(id,true);
    f.ok('install'); f.ok('doctor'); f.ok('uninstall');
    assert.ok(!existsSync(f.path));
  });
}
test('保留其他钩子、权限和原始字节',()=>{
  const f=fixture('claude');
  mkdirSync(dirname(f.path));
  const original='{"permissions":{},"hooks":{"Stop":[],"UserPromptSubmit":[{"hooks":[{"type":"command","command":"echo safe"}]}]}}\r\n';
  writeFileSync(f.path,original);
  f.ok('install');
  const obj=JSON.parse(f.read());
  assert.deepEqual(obj.permissions,{});
  assert.equal(obj.hooks.UserPromptSubmit.length,2);
  assert.equal(obj.hooks.UserPromptSubmit[0].hooks[0].command,'echo safe');
  f.ok('doctor'); f.ok('uninstall');
  assert.equal(f.read(),original);
});
test('保留项目原有指令',()=>{
  const f=fixture('dsh');
  writeFileSync(f.path,'# example');
  f.ok('install');assert.match(f.read(),/^# example/);
  f.ok('uninstall');assert.equal(f.read(),'# example');
});
test('检测人工修改，不重写和卸载',()=>{
  const f=fixture('cursor');
  f.ok('install'); writeFileSync(f.path,'custom');
  for (const action of ['install','doctor','uninstall']) assert.notEqual(f.run(action).status,0);
  assert.equal(f.read(),'custom');
});
test('拒绝无效 JSON、错误结构和已关闭的 ZCode 钩子',()=>{
  const f=fixture('zcode');
  mkdirSync(dirname(f.path));
  for(const item of ['{','null','{"hooks":[]}', '{"hooks":{"enabled":false}}']){
    writeFileSync(f.path,item);
    assert.notEqual(f.run('install').status,0);
    assert.equal(f.read(),item);
  }
});
test('拒绝通过链接写入外部目录',{skip:process.platform==='win32'},()=>{
  const f=fixture('codex');
  symlinkSync(f.home,dirname(f.path));
  assert.notEqual(f.run('install').status,0);
  assert.ok(!existsSync(join(f.home,'hooks.json')));
});
test('同一工作区的两个指令适配器共用一段内容',()=>{
  const f=fixture('dsh');
  f.ok('install');
  const home=f.home;
  const check=spawnSync(process.execPath,[cli,'install','MiniMax Code','--project',f.project],
    {env:{PATH:process.env.PATH,HOME:home,USERPROFILE:home},encoding:'utf8'});
  assert.equal(check.status,0,check.stderr);
  assert.equal(f.read().split('<!-- prompt-update:start -->').length,2);
});
