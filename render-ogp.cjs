const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ROOT = __dirname;
const WIDTH = 1200, HEIGHT = 630;
const FONT_LINKS = [
  '@fontsource/dotgothic16/400.css',
  '@fontsource/montserrat/600.css',
];

function dataURI(file) {
  const type = {'.woff2':'font/woff2','.woff':'font/woff','.webp':'image/webp'}[path.extname(file)];
  if (!type) throw Error(`Unsupported OGP asset: ${file}`);
  return `data:${type};base64,${fs.readFileSync(file).toString('base64')}`;
}

// Embed only the local assets in the capture document; no HTTP server or CDN is needed.
function captureHTML() {
  let html = fs.readFileSync(path.join(ROOT,'ogp.html'),'utf8');
  for (const name of FONT_LINKS) {
    const href = `node_modules/${name}`;
    const link = `<link rel="stylesheet" href="${href}">`;
    const file = path.join(ROOT,href);
    if (!html.includes(link)) throw Error(`Missing OGP font link: ${href}`);
    const css = fs.readFileSync(file,'utf8').replace(/url\(\s*['"]?(\.\/files\/[^)'"\s]+)['"]?\s*\)/g,
      (_, rel) => `url("${dataURI(path.resolve(path.dirname(file),rel))}")`);
    html = html.replace(link, () => `<style>${css}</style>`);
  }
  const atlas = 'src/img/led-atlas.webp';
  if (!html.includes(`'${atlas}'`)) throw Error('OGP atlas path not found');
  return html.replace(`'${atlas}'`, () => JSON.stringify(dataURI(path.join(ROOT,atlas))));
}

function verifyPNG(buffer) {
  assert.ok(buffer.length > 33 && buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])), 'OGP is not a PNG');
  assert.equal(buffer.toString('ascii',12,16),'IHDR');
  assert.equal(buffer.readUInt32BE(16),WIDTH,'OGP width');
  assert.equal(buffer.readUInt32BE(20),HEIGHT,'OGP height');
}

async function renderOGP(output) {
  const html = captureHTML();
  const {chromium} = require('playwright');
  const browser = await chromium.launch({headless:true});
  try {
    const page = await browser.newPage({viewport:{width:WIDTH,height:HEIGHT},deviceScaleFactor:1,reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setContent(html,{waitUntil:'load',timeout:30000});
    await page.waitForFunction(() => document.querySelector('#capture').getAttribute('aria-busy') === 'false' || !document.querySelector('#error').hidden,{},{timeout:30000});
    const status = await page.evaluate(async () => {
      const error = document.querySelector('#error');
      if (!error.hidden) return error.textContent;
      for (const [font, selector] of [['400 120px DotGothic16','h1'],['600 27px Montserrat','.domain']]) {
        const faces = await document.fonts.load(font, document.querySelector(selector).textContent);
        if (!faces.length || faces.some(f => f.status !== 'loaded')) return `Font not loaded: ${font}`;
      }
      await document.fonts.ready;
      const frame = document.querySelector('#capture').getBoundingClientRect();
      for(const el of document.querySelectorAll('h1 span,.domain')) {
        const range = document.createRange(); range.selectNodeContents(el);
        const r = range.getBoundingClientRect();
        if(r.left<frame.left || r.right>frame.right || r.top<frame.top || r.bottom>frame.bottom) return `OGP text outside frame: ${el.textContent}`;
      }
      return null;
    });
    if (status || errors.length) throw Error(`OGP rendering failed: ${[status,...errors].filter(Boolean).join('; ')}`);
    const image = await page.locator('#capture').screenshot({type:'png',animations:'disabled',scale:'css',timeout:30000});
    verifyPNG(image);
    fs.writeFileSync(output,image);
    console.log('Generated ogp.png (1200 × 630)');
  } finally { await browser.close(); }
}

module.exports = {renderOGP,verifyPNG,captureHTML};
