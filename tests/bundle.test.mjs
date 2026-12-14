import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const destination=mkdtempSync(join(tmpdir(),'prompt-update bundle '));
const bundle=fileURLToPath(new URL('../src/bundle.mjs',import.meta.url));
const result=spawnSync(process.execPath,[bundle,destination],{encoding:'utf8'});
assert.equal(result.status,0,result.stderr);
for (const id of ['claude','codebuddy','antigravity']) {
  test(id + ' 独立分发包从带空格路径运行',()=>{
    const dir=join(destination,'prompt-update-'+id);
    const portable = id === 'antigravity';
    const config=JSON.parse(readFileSync(join(dir,portable?'hooks.json':'hooks/hooks.json'),'utf8'));
    const entry=config.hooks.UserPromptSubmit[0];
    const placeholder='$'+'{'+(portable ? '' : id.toUpperCase()+'_')+'PLUGIN_ROOT}';
    const cmd=portable ? entry.command : entry.hooks[0].command.replace(placeholder,dir);
    const args=portable ? entry.args.map(s=>s.replace(placeholder,dir)) : [];
    const r=spawnSync(cmd,args,{cwd:dir,shell:!portable,input:'{"prompt":"帮我看看"}',encoding:'utf8',timeout:5000});
    assert.equal(r.status,0,r.stderr);
    const reply=JSON.parse(r.stdout);
    assert.match(portable ? reply.additional_context : reply.hookSpecificOutput.additionalContext,/复现/);
  });
}
test('独立技能只需一份 Markdown',()=>{
  const skill=readFileSync(join(destination,'prompt-update','SKILL.md'),'utf8');
  assert.match(skill,/^---\nname: prompt-update\ndescription:/);
  assert.match(skill,/verification_plan/);
});
test('随仓库提供的技能与模板同步',()=>{
  const source=readFileSync(new URL('../skills/prompt-update/SKILL.md',import.meta.url),'utf8');
  assert.equal(source.replaceAll('\r\n','\n'),readFileSync(join(destination,'prompt-update','SKILL.md'),'utf8'));
});
