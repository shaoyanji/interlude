import { readFile, writeFile, mkdir, cp, readdir, rm } from 'node:fs/promises';
import { build } from 'esbuild';
import { zipSync } from 'fflate';
import Ajv from 'ajv';
import standalone from 'ajv/dist/standalone/index.js';
import { createHash } from 'node:crypto';
import { relative, sep } from 'node:path';

const output = 'dist/extension';
const firefox = 'dist/firefox';
const web = 'dist/site';
await rm('dist', {recursive: true, force: true});
await mkdir(output, {recursive: true});
const schema = JSON.parse(await readFile('site/interlude.schema.json', 'utf8'));
const ajv = new Ajv({code: {source: true}, ownProperties: true, strict: true});
const validator = standalone(ajv, ajv.compile(schema));
await writeFile('dist/validator.cjs', validator);
await build({
  entryPoints: ['src/exchange.mjs'],
  outfile: output + '/exchange.js',
  bundle: true,
  globalName: 'Exchange',
  platform: 'browser',
  target: ['chrome110', 'firefox109'],
  minify: true,
  legalComments: 'eof'
});

const manifest = JSON.parse(await readFile('extension/manifest.json','utf8'));
const {version, dependencies} = JSON.parse(await readFile('package.json','utf8'));
if (version !== manifest.version) throw new Error('Manifest and package versions must match.');
let notices = '';
for (const name of [...Object.keys(dependencies), 'ajv']) {
  const {version} = JSON.parse(await readFile('node_modules/' + name + '/package.json', 'utf8'));
  notices += name + ' ' + version + '\n\n' + await readFile('node_modules/' + name + '/LICENSE', 'utf8') + '\n\n';
}
await writeFile(output + '/licenses.txt', notices);
await cp('extension', output, {recursive: true});
await cp('site', output, {recursive: true});
await cp('site/llm.txt', output + '/llms.txt');
await cp(output, web, {recursive: true, filter: path => !/(manifest\.json|open\.js)$/.test(path)});
await cp(output, firefox, {recursive: true});
const firefoxManifest = {
  ...manifest,
  background: {scripts: [manifest.background.service_worker]},
  browser_specific_settings: {
    gecko: {id: 'interlude@shaoyanji.github.io', strict_min_version: '109.0'}
  }
};
await writeFile(firefox + '/manifest.json', JSON.stringify(firefoxManifest, null, 2) + '\n');

async function archive(root, filename) {
  const entries = {};
  const files = await readdir(root, {recursive: true, withFileTypes: true});
  const paths = files.filter(file => file.isFile()).map(file => file.parentPath + '/' + file.name);
  for (const path of paths.sort()) {
    entries[relative(root, path).split(sep).join('/')] = await readFile(path);
  }
  const zip = zipSync(entries, {level: 9, mtime: new Date(2020, 0, 1)});
  await writeFile(filename, zip);
  return createHash('sha256').update(zip).digest('hex') + '  ' + filename.split('/').at(-1);
}

const extensionHash = await archive(output, web + '/interlude.zip');
const firefoxHash = await archive(firefox, web + '/interlude-firefox.zip');
const websiteHash = await archive(web, 'dist/interlude-pages.zip');
await writeFile('dist/SHA256SUMS', extensionHash + '\n' + firefoxHash + '\n' + websiteHash + '\n');
console.log('Interlude ' + version + ' built in ' + web + ', ' + output + ' and ' + firefox);
