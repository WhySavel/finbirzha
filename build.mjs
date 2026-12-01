import {mkdir,readFile,writeFile} from 'node:fs/promises';
const assets = {};
for (const [path,file,type] of [
  ['/','page.html','text/html'],
  ['/app.js','app.js','text/javascript'],
  ['/style.css','style.css','text/css']
]) {
  assets[path] = {type,body:await readFile('worker/'+file,'utf8')};
}
assets['/finuniversity-logos.png'] = {
  type:'image/png',
  binary:true,
  body:(await readFile('worker/finuniversity-logos.png')).toString('base64')
};
await mkdir('dist/server',{recursive:true});
await writeFile('dist/server/index.js','const assets = '+JSON.stringify(assets)+';\n'+await readFile('worker/index.js','utf8'));
