import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { documentFor } from './adapters.mjs';

const destination = resolve(process.argv[2] || 'dist');
const plugin = join(destination,'prompt-update-antigravity');
const skill = join(destination,'prompt-update');
const put = (path, data) => writeFileSync(path, typeof data === 'string' ? data : JSON.stringify(data,null,2)+'\n', {flag:'wx'});
mkdirSync(destination,{recursive:true});
mkdirSync(plugin);
mkdirSync(skill);
put(join(skill,'SKILL.md'),documentFor('workbuddy',{}));
put(join(plugin,'plugin.json'),{
  $schema:'https://agent-plugins.org/schemas/1.1.0/plugin.schema.json',
  name:'prompt-update', version:'1.0.0', description:'Prompt_update — prepare requirements and verification steps before a task.',
  extensions:{'com.google.antigravity':{}}
});
put(join(plugin,'hooks.json'),{
  $schema:'https://agent-plugins.org/schemas/1.1.0/hooks.schema.json',
  hooks:{UserPromptSubmit:[{command:'node',args:['${PLUGIN_ROOT}/src/hook.mjs','--portable']}]}
});
for (const dir of ['src','prompts']) mkdirSync(join(plugin,dir));
for (const file of ['src/hook.mjs','src/engine.mjs','prompts/policy.json']) {
  copyFileSync(new URL('../'+file,import.meta.url),join(plugin,file));
}

for (const host of ['claude','codebuddy']) {
  const folder=join(destination,'prompt-update-'+host);
  const manifest='.'+host+'-plugin';
  const rootVariable='$'+'{'+host.toUpperCase()+'_PLUGIN_ROOT}';
  mkdirSync(folder);
  for(const dir of [manifest,'hooks','src','prompts']) mkdirSync(join(folder,dir));
  put(join(folder,manifest,'plugin.json'),{
    name:'prompt-update',version:'1.0.0',author:{name:'Prompt_update contributors'},description:'Prepare requirements and verification steps for each task.'
  });
  put(join(folder,'hooks','hooks.json'),{
    hooks:{UserPromptSubmit:[{hooks:[{type:'command',command:'node "'+rootVariable+'/src/hook.mjs"'}]}]}
  });
  for (const file of ['src/hook.mjs','src/engine.mjs','prompts/policy.json']) {
    copyFileSync(new URL('../'+file,import.meta.url),join(folder,file));
  }
}
console.log(destination);
