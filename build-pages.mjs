import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';

const backend = new URL(process.argv[2] ?? '');
if (backend.protocol !== 'https:' || backend.href !== backend.origin + '/') {
  throw new Error('Укажите HTTPS-адрес сервера без пути.');
}
const directory = 'dist/pages';
await mkdir(directory, { recursive: true });
const html = (await readFile('worker/page.html', 'utf8'))
  .replace('<head>', '<head><meta name="api-origin" content="'+backend.origin+'"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; connect-src '+backend.origin+'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data:; object-src \'none\'; base-uri \'none\'; form-action \'self\'">')
  .replaceAll('href="/', 'href="./')
  .replaceAll('src="/', 'src="./');
await writeFile(directory+'/index.html', html);
await writeFile(directory+'/.nojekyll', '');
for (const file of ['app.js', 'style.css', 'finuniversity-logos.png']) {
  await copyFile('worker/'+file,directory+'/'+file);
}
