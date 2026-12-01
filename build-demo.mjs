import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';

await mkdir('demo',{recursive:true});
for (const file of ['app.js','style.css','finuniversity-logos.png']) {
  await copyFile('worker/'+file,'demo/'+file);
}
await copyFile('worker/index.js','demo/backend.mjs');
await copyFile('demo-api.mjs','demo/demo-api.mjs');
const page = (await readFile('worker/page.html','utf8'))
  .replace('<head>','<head><meta name="browser-demo" content="true">')
  .replaceAll('href="/','href="./demo/')
  .replaceAll('src="/','src="./demo/')
  .replace('app.js?v=catalog','app.js?v=demo')
  .replace('<main id="root"', '<aside class="wrap"><p class="empty" style="margin-top:16px;padding:12px">Демоверсия. Данные и отклики доступны только в этом браузере.</p></aside><main id="root"');
await writeFile('index.html',page);
