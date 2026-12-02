// Capture real scrubber frames at the viewer's compressed pace.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {join,resolve} from 'node:path';
import {mkdtemp,rm,copyFile,mkdir} from 'node:fs/promises';
import {openViewer,root} from './headless-viewer.mjs';

const destination = resolve(process.argv.find(arg=>arg.startsWith('--out='))?.slice(6) || join(root,'shots'));
const scratch = await mkdtemp(join(root,'.replay-'));
let viewer, encoder;
try {
  viewer = await openViewer();
  const context = await viewer.browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  const published = process.argv.includes('--published-data');
  await context.route('**/*',async route=>{
    const url = new URL(route.request().url());
    const local = url.origin === new URL(viewer.url).origin;
    const feed = url.origin === 'https://loopfunder.com' && url.pathname === '/api/desk' && ['activity','timeline'].includes(url.searchParams.get('action'));
    if (route.request().method() !== 'GET') return route.abort();
    if (published && local && /^\/prop-kit\/(?:props\/(?:k\d{3}|index)\.json|thumbs\/(?:slot-)?k\d{3}\.svg)$/.test(url.pathname)) {
      const response = await route.fetch({url:'https://loopfunder.github.io'+url.pathname,maxRedirects:0});
      return route.fulfill({response});
    }
    if (local) return viewer.serve(route);
    if (published && feed) return route.continue();
    return route.abort();
  });
  const page = await context.newPage();
  await page.goto(viewer.url+'?replay=1');
  await page.waitForSelector('#replay-panel[data-ready="true"]');
  await page.locator('.viewer').scrollIntoViewIfNeeded();
  const bounds = await page.locator('.viewer').boundingBox();
  const size = 'scale=' + 2*Math.floor(bounds.width/2) + ':' + 2*Math.floor(bounds.height/2);
  const range = page.locator('#scrub');
  const length = Number(await range.getAttribute('max'));
  if (!length) throw Error('The published street has no replay frames.');
  const rate = Math.max(4,length / 40);
  encoder = spawn('ffmpeg',['-hide_banner','-loglevel','error','-f','image2pipe','-framerate',String(rate),'-i','pipe:0','-vf',size,'-c:v','libvpx-vp9','-pix_fmt','yuv420p','-crf','25','-b:v','0',join(scratch,'replay.webm')],{stdio:['pipe','inherit','inherit']});
  const finished = once(encoder,'close');
  // Report encoder failures even if they close the input pipe mid-capture.
  encoder.stdin.on('error',()=>{});
  for (let step=0;step<=length;step++) {
    await range.evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input'));},step);
    const image = await page.locator('.viewer').screenshot({type:'jpeg',quality:93,...(step===length ? {path:join(scratch,'replay.jpg')} : {})});
    await new Promise((resolve,reject)=>encoder.stdin.write(image,error=>error ? reject(error) : resolve()));
  }
  encoder.stdin.end();
  if ((await finished)[0] !== 0) throw Error('Video encoding failed');
  await mkdir(destination,{recursive:true});
  for (const file of ['replay.webm','replay.jpg']) await copyFile(join(scratch,file),join(destination,file.replace('replay','build-history')));
  console.log('Captured '+(length+1)+' frames, ending with '+await page.locator('#replay-count').innerText()+'. Exported build-history.webm and build-history.jpg to '+destination+'.');
} finally {
  encoder?.kill();
  await viewer?.close();
  await rm(scratch,{recursive:true,force:true});
}
