// Public CDN Worker demo · Slym B.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const read = (file, encoding = 'utf8') => readFile(new URL(file, import.meta.url), encoding);
const worker = await read('../worker.js');
if (!worker.includes('export default {')) throw new Error('Unexpected Worker entry point');
const { version } = JSON.parse(await read('../package.json'));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Expected a release version');
const assets = {
  CURRENT_VERSION: version,
  IMAGE_SAMPLE: await read('assets/blue-hour.jpg', 'base64'),
  ZIP_SAMPLE: await read('assets/blue-hour.zip', 'base64'),
  VIDEO_SAMPLE: await read('assets/blue-hour.mp4', 'base64'),
  FONT_BODY: await read('assets/InterVariable.woff2', 'base64'),
  FONT_TITLE: await read('assets/BricolageGrotesque.woff2', 'base64'),
  COFFEE_ICON: await read('assets/coffee.png', 'base64'),
  FONT_LICENSES: [await read('assets/Inter-LICENSE.txt'), await read('assets/Bricolage-LICENSE.txt')].join('\n'),
  WORKER_CODE: worker.replace('export default {', 'const worker = {').replace(/<\/script/gi, '<\\/script'),
};
let page = await read('template.html');
for (const [placeholder, value] of Object.entries(assets)) {
  if (!page.includes(placeholder)) throw new Error('Missing placeholder: ' + placeholder);
  page = page.replace(placeholder, () => value);
}
const output = new URL('../dist/demo.html', import.meta.url);
if (process.argv.includes('--check')) {
  if (page !== await read('../dist/demo.html')) throw new Error('Demo out of date. Run npm run demo.');
  console.log('Offline demo matches its sources.');
} else {
  await mkdir(new URL('.', output), { recursive: true });
  await writeFile(output, page);
  console.log('Open in a browser / Ouvrir dans un navigateur\n' + fileURLToPath(output));
}
