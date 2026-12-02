// Development only. Serve the public Pages paths at their project prefix.
import {readFile, readdir} from 'node:fs/promises';
import {join, extname} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';

export const root = fileURLToPath(new URL('../',import.meta.url));
// Build the same in-memory index without writing generated data into the checkout.
export async function localIndex() {
  const {buildPropsIndex, addedBy} = await import('./registry/registry-format.mjs');
  const files = (await readdir(join(root, 'props'))).filter(name => /^k\d{3}\.json$/.test(name));
  const entries = await Promise.all(files.map(async file => ({
    file, text:await readFile(join(root,'props',file),'utf8'), ...addedBy(file,root)
  })));
  const {index, skipped} = buildPropsIndex(entries);
  if (skipped.length) throw Error(skipped[0].reason);
  return index;
}
export async function openViewer() {
  let driver;
  try { driver = await import('playwright'); }
  catch {
    // The Python distribution also ships the JavaScript driver.
    const path = execFileSync('python3',['-c',"import pathlib,playwright; print(pathlib.Path(playwright.__file__).parent/'driver/package/index.mjs')"],{encoding:'utf8'}).trim();
    driver = await import(pathToFileURL(path));
  }
  const args = ['--use-gl=angle','--use-angle=swiftshader-webgl','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist','--disable-background-networking'];
  const executablePath = process.argv.find(arg=>arg.startsWith('--browser='))?.slice('--browser='.length);
  if (process.argv.includes('--single-process')) args.push('--single-process','--in-process-gpu');
  const options = {headless:true,args};
  const browser = executablePath ? await driver.chromium.launch({...options,executablePath}) :
    await driver.chromium.launch(options).catch(()=>driver.chromium.launch({...options,channel:'chrome'}));
  const types = {'.js':'application/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.jpg':'image/jpeg','.webm':'video/webm'};
  const allowed = /^(index\.html|src\/[\w-]+\.(js|css|jpg|svg)|props\/(index|k\d{3})\.json|thumbs\/(slot-)?k\d{3}\.svg|shots\/replay\.(webm|jpg)|vendor\/three\/(?:[\w.-]+\/)*[\w.-]+\.js)$/;
  const url = 'https://prop-kit.test/prop-kit/';
  let registry;
  const site = process.argv.find(arg=>arg.startsWith('--site='))?.slice('--site='.length) || root;
  async function serve(route) {
    const request = route.request();
    if (request.method() !== 'GET' || !request.url().startsWith(url)) return route.abort();
    const name = new URL(request.url()).pathname.slice('/prop-kit/'.length) || 'index.html';
    if (name === 'props/index.json') return route.fulfill({json:await (registry ??= localIndex())});
    if (!allowed.test(name) || name.includes('..')) return route.fulfill({status:404});
    try {
      return await route.fulfill({contentType:types[extname(name)],body:await readFile(join(site,name))});
    } catch { return route.fulfill({status:404}); }
  }
  return {browser,url,serve,close:()=>browser.close()};
}
