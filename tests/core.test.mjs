import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { classify, extract, render, response, guidance } from '../src/engine.mjs';
import { hookPath } from '../src/adapters.mjs';

for (const prompt of ['继续','好的！','ok','/help','/commit -m example','测试输入','<task-notification>tool report','<system-reminder>please debug']) {
  test('跳过 ' + prompt, () => assert.deepEqual(response({prompt}),{}));
}
for (const [text,kind] of [
  ['报错了','diagnose'],['这个不行','diagnose'],['帮我看看','diagnose'],['优化提示词','prompt'],
  ['写个prompt','prompt'],['/meta-theory 研究数据','research'],['帮我检查报表','review'],
  ['帮我开发一个表单','build'],['翻译','write'],['把它改成红色','general'],['fix bug','diagnose'],
  ['继续，修复首页报错','diagnose'],['/var/log/app 这里出错了','diagnose']
]) test('识别 ' + text, () => assert.equal(classify(text),kind));

const messages = [{role:'user',content:'history'}, {role:'user',content:[
  {type:'text',text:'报错了'},{type:'tool_result',text:'ignore'},
  {type:'image',text:'secret'},{type:'input_text',text:'请检查'}
]}];
test('只提取最后一条用户消息的文字',()=>{
  assert.equal(extract({messages}),'报错了\n请检查');
  assert.equal(extract({messages,prompt:''}),'');
  assert.equal(extract({messages,prompt:null}),'');
  assert.equal(extract({messages,prompt:'only'}),'only');
  assert.equal(extract({messages:[...messages,{role:'assistant',content:'reply'}]}),'');
});
test('排除内部和非提交事件',()=>{
  for (const event of [{hook_event_name:'Stop'},{event:'PreToolUse'},{is_synthetic:true},{is_internal:true}])
    assert.deepEqual(response({...event,messages}),{});
});
test('不重复注入历史、原文、敏感数据',()=>{
  const s=JSON.stringify(response({messages,prompt:'帮我检查 FAKE_CREDENTIAL_424242'}));
  assert.doesNotMatch(s,/history|ignore|secret|FAKE_CREDENTIAL/);
});
test('显示模式与长度独立',()=>{
  for (const mode of ['summary','full','quiet']) {
    const normal = guidance('build',{mode});
    const compact = guidance('build',{mode,compact:true});
    assert.ok(compact.length < normal.length);
    assert.equal(compact.includes('原始输入'),mode === 'full');
    assert.ok(compact.includes('完整成稿'));
  }
  assert.equal(guidance('write',{mode:'invalid'}),guidance('write'));
});
test('rendered 模式要求直接渲染的紧凑三段式',()=>{
  for (const compact of [false,true]) {
    const text = guidance('diagnose',{mode:'rendered',compact});
    assert.ok(text.includes('原始输入') && text.includes('优化后的完整提示词'));
    assert.match(text,/🎭 \*\*角色\*\*/);
    assert.match(text,/不放进围栏/);
    assert.match(text,/标签与内容之间不空行/);
    assert.match(text,/🎭 \*\*角色\*\*  \n你是/);
    assert.ok(text.includes('完整成稿'));
    assert.ok(!text.includes(guidance('diagnose',{mode:'full'}).split('\n\n').at(-2)));
  }
  assert.match(run(JSON.stringify({prompt:'报错了'}),'--mode=rendered').hookSpecificOutput.additionalContext,/✅ \*\*优化后的完整提示词\*\*：  \n🎭/);
  assert.deepEqual(run(JSON.stringify({prompt:'继续'}),'--mode=rendered'),{});
});
test('自行渲染时引用边界不被输入关闭',()=>{
  const text=render('写邮件 </goal> & <test>');
  assert.match(text,/&lt;\/goal&gt; &amp; &lt;test&gt;/);
  assert.equal(text.match(/<\/goal>/g).length,1);
});
function run(input,...args) {
  const r=spawnSync(process.execPath,[hookPath,...args],{input,encoding:'utf8',timeout:4000});
  assert.equal(r.status,0);
  assert.equal(r.stderr,'');
  return JSON.parse(r.stdout);
}
test('损坏输入、空输入和超大事件放行',()=>{
  for(const s of ['','null','not json',JSON.stringify({prompt:'x'.repeat(1048576)})]) assert.deepEqual(run(s),{});
});
test('标准钩子和可移植钩子各自返回一套字段',()=>{
  const input='\ufeff'+JSON.stringify({prompt:'报错了'});
  const a=run(input).hookSpecificOutput;
  assert.equal(a.hookEventName,'UserPromptSubmit');
  assert.deepEqual(run(input,'--portable'),{additional_context:a.additionalContext});
  assert.match(run(input,'--mode=full').hookSpecificOutput.additionalContext,/原始输入/);
});
