const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {parseWorks,render,compactJS}=require('./build.cjs');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const template=read('src/index.html');
const schema=()=>JSON.parse(read('src/schema.json'));
const data=read('works.txt');
const jsonld=html=>JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
const workList=html=>jsonld(html)['@graph'].find(x=>x['@type']==='ItemList');
const example='title = A & <B>\nsubtitle = test\ndescription = </script><script>bad</script>\nurl = https://example.com/?a=1&b=2\nimage = https://example.com/a.webp';
test('current works and counts',()=>{
 const g=parseWorks(data), html=render(g,template,schema());
 const total=Object.values(g).reduce((sum,entries)=>sum+entries.length,0);
 assert.equal(workList(html).numberOfItems,total);
 assert.equal((html.match(/class="work-link"/g)||[]).length,total);
 assert.deepEqual(workList(html).itemListElement.map(x=>x.item.name),Object.values(g).flat().map(w=>[w.title,w.subtitle].filter(Boolean).join(' ')));
 for(const [category,entries] of Object.entries(g)){
  assert.equal(html.includes(`id="g-${category}"`),entries.length>0);
 }
});
test('additional works, counts, escaped markup and structured data',()=>{
 const original=parseWorks(data), total=Object.values(original).flat().length;
 const g=parseWorks(data+'\n[Development]\n'+example+'\n'), html=render(g,template,schema());
 assert.equal(g.dev.length,original.dev.length+1);assert.equal(workList(html).numberOfItems,total+1);
 assert.ok(html.includes(`開発　${g.dev.length}件`));assert.match(html,/A &amp; &lt;B&gt;/);assert.ok(!html.includes('</script><script>bad</script>'));
 assert.equal(workList(html).itemListElement.find(x=>x.item.name==='A & <B> test').item.description,'</script><script>bad</script>');
});
test('empty categories are omitted',()=>{
 const html=render(parseWorks('[Music]\n'+example),template,schema());
 assert.equal(workList(html).numberOfItems,1);assert.ok(!html.includes('id="g-dev"'));assert.ok(!html.includes('href="#g-dev"'));
});
test('invalid data fails clearly',()=>{
 assert.throws(()=>parseWorks('[Unknown]\n'+example),/不明なカテゴリー/);
 assert.throws(()=>parseWorks('[Music]\ntitle=x'),/description/);
 assert.throws(()=>parseWorks('[Music]\n'+example.replace('https://example.com/?a=1&b=2','javascript:alert(1)')),/HTTP/);
 assert.throws(()=>parseWorks('[Music]\n'+example.replace('https://example.com/a.webp','thumbnails/../secret.webp')),/不正なURL/);
});
test('local thumbnails resolve to published paths',()=>{
 const g=parseWorks(data), html=render(g,template,schema());
 const local=Object.values(g).flat().filter(w=>w.image?.startsWith('thumbnails/'));
 for(const w of local){
  assert.ok(html.includes(`src="${w.image}"`));
  assert.ok(workList(html).itemListElement.some(x=>x.item.image===`https://ebii.net/${w.image}`));
 }
 const existing='img/led-atlas.webp';
 const fixture=render(parseWorks('[Music]\n'+example.replace('https://example.com/a.webp',existing)),template,schema());
 assert.ok(fixture.includes(`src="${existing}"`));
 assert.equal(workList(fixture).itemListElement[0].item.image,`https://ebii.net/${existing}`);
});
test('missing thumbnails retain URLs; omitted thumbnails omit image markup',()=>{
 const warnings=[];
 const missing='thumbnails/__missing-test-thumbnail__.webp';
 for(const image of [missing,'img/__missing-test-thumbnail__.webp','',null]){
  const input='[Music]\n'+(image===null?example.split('\nimage =')[0]:example.replace('https://example.com/a.webp',image));
  const groups=parseWorks(input,{onMissingImage:message=>warnings.push(message)});
  const html=render(groups,template,schema());
  assert.equal(groups.music.length,1);
  assert.equal(workList(html).numberOfItems,1);
  const item=workList(html).itemListElement[0].item;
  if(image){
   assert.equal(groups.music[0].image,image);
   assert.equal(item.image,`https://ebii.net/${image}`);
   assert.ok(html.includes(`<img src="${image}"`));
  }else{
   assert.ok(!Object.hasOwn(item,'image'));
   assert.doesNotMatch(html,/<a class="work-link"[^>]*>\s*<img/);
  }
  assert.ok(html.includes('A &amp; &lt;B&gt;'));
 }
 assert.equal(warnings.length,2);
 assert.ok(warnings[0].includes(missing));
});
test('JS fallback reduces code and retains ASI semantics',()=>{
 const source=read('src/js/site.js');assert.ok(compactJS(source).length<source.length);
 const vm=require('node:vm');const sample='function f(){return\n  42;} f();';assert.equal(vm.runInNewContext(compactJS(sample)),undefined);
});

test('page metadata and thumbnail aspect ratio',()=>{
 const html=render(parseWorks(data),template,schema());
 const title='エイビーのサイト';
 const description='いろいろなものを作る甲殻類クリエイター・エイビーの公式サイト。音楽制作、Webサービス・ゲーム開発、鉄道・旅行などなど。';
 assert.ok(html.includes(`<title>${title}</title>`));
 for(const key of ['property="og:title"','name="twitter:title"']) assert.ok(html.includes(`${key} content="${title}"`));
 for(const key of ['name="description"','property="og:description"','name="twitter:description"']) assert.ok(html.includes(`${key} content="${description}"`));
 assert.equal(jsonld(html)['@graph'].find(x=>x['@type']==='ProfilePage').description,description);
 assert.match(read('src/css/site.css'),/\.s41[^{}]*\{[^{}]*object-fit:cover[^{}]*\}/);
});


test('opening artwork survives minification and compressed assets match originals',async()=>{
 const {build}=require('./build.cjs'); const zlib=require('node:zlib');
 const art=template.match(/^<!doctype html>\s*(<!--[\s\S]*?-->)\s*/i)[1];
 assert.match(art,/ソースでもゆっくりしていってね。/);
 if(process.env.VERIFY_EXISTING_DIST!=='1') await build({precompress:true});
 const root=path.join(__dirname,'dist');
 const html=read('dist/index.html');
 for(const w of Object.values(parseWorks(data)).flat().filter(w=>w.image?.startsWith('thumbnails/'))){
   const source=path.join(__dirname,'src',w.image);
   if(fs.statSync(source,{throwIfNoEntry:false})?.isFile()){
     assert.deepEqual(fs.readFileSync(path.join(root,w.image)),fs.readFileSync(source));
   }
   assert.ok(html.includes(w.image));
 }
 assert.ok(html.startsWith('<!DOCTYPE html>\n'+art+'\n<html'));
 for(const file of ['css/site.css','js/boot.js','js/site.js']){
   const ext=path.extname(file), dir=path.dirname(file), prefix=path.basename(file,ext)+'.';
   const matches=fs.readdirSync(path.join(root,dir)).filter(f=>f.startsWith(prefix)&&f.endsWith(ext));
   assert.equal(matches.length,1);
   const name=dir+'/'+matches[0];
   const hash=require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex').slice(0,12);
   assert.equal(name,file.slice(0,-ext.length)+'.'+hash+ext);
   assert.ok(html.includes(name));
 }
 for(const f of fs.readdirSync(root,{recursive:true}).filter(f=>/\.(html|css|js|svg|xml|txt)$/i.test(f))){
   const file=path.join(root,f), original=fs.readFileSync(file);
   assert.deepEqual(zlib.brotliDecompressSync(fs.readFileSync(file+'.br')),original);
   assert.deepEqual(zlib.gunzipSync(fs.readFileSync(file+'.gz')),original);
 }
});

test('depth indicator is a background watermark without a left ruler',()=>{
 const html=render(parseWorks(data),template,schema());
 const css=read('src/css/site.css'), js=read('src/js/site.js');
 assert.match(html,/<\/section><\/div>\s*<canvas class="fxdots"[^>]*><\/canvas>\s*<div id="viewport-depth" class="depth"[^>]*>[\s\S]*?<\/body>/);
 assert.match(js,/addEventListener\('scroll', queueUpdate, \{ passive: true \}\)/);
 assert.match(js,/num.textContent = label/);
 assert.ok(js.indexOf('num.textContent = label')<js.indexOf('await getLEDImages()'));
 assert.match(js,/new ResizeObserver\(queueUpdate\)/);
 assert.ok(!html.includes('class="vline '));
 assert.ok(!js.includes("document.querySelector('.vline')"));
 assert.match(css,/#viewport-depth\{position:fixed;inset:auto max\(12vw,32px\) max\(12vh,32px\) auto;z-index:2;/);
 assert.match(css,/\.sea>main,\.sea>section,\.sea>\.wave\{z-index:3\}/);
 assert.ok(!js.includes("dep.classList.toggle('show'"));
 assert.match(js,/dep\.classList\.toggle\('is-visible', hero\.getBoundingClientRect\(\)\.bottom <= \(mobile\.matches \? vh \* \.25 : 0\) && scrollY > 0\)/);
 assert.match(css,/#viewport-depth:not\(\.is-visible\)\{visibility:hidden;opacity:0;transition:opacity 1\.25s ease-in-out,color 1\.8s ease-in-out,visibility 0s 1\.25s\}/);
 assert.match(css,/#viewport-depth \.dv\{font-size:32vw\}/);
 assert.match(css,/#viewport-depth\{inset:auto calc\(max\(12vw,22px\) \+ env\(safe-area-inset-right,0px\)\) calc\(max\(12svh,24px\) \+ env\(safe-area-inset-bottom,0px\)\) auto/);
 assert.match(css,/#viewport-depth\{[^}]*transition:opacity 1\.25s ease-in-out,color 1\.8s ease-in-out,visibility 0s/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{#viewport-depth,#viewport-depth:not\(\.is-visible\)\{transition:none\}\}/);
 assert.match(css,/#viewport-depth \.dv\{[^}]*min-width:3ch/);
 assert.match(css,/#viewport-depth \.dv\{[^}]*12vw/);
 assert.match(css,/#viewport-depth\{[^}]*opacity:\.36/);
 assert.ok(!js.includes('bignum'));
 assert.ok(!css.includes('.bignum'));
 assert.match(css,/#viewport-depth \.dr\{[^}]*mask:radial-gradient/);
 assert.match(css,/\.sea main\{padding:0 20px!important\}/);
});

test('header has fully rounded ends and no inset outline',()=>{
 const css=read('src/css/site.css');
 assert.match(css,/\.header\.scrolled\{top:12px;[^}]*border-radius:999px;border:0;[^}]*box-shadow:0 8px 24px rgba\(0,4,40,\.18\)!important\}/);
 assert.match(css,/\.header\.scrolled\{top:8px;[^}]*border-radius:999px;/);
 assert.match(css,/\.header:not\(\.scrolled\) \.gnav\{[^}]*border-radius:999px;[^}]*border:0;box-shadow:0 6px 20px rgba\(0,10,60,\.12\)\}/);
});


test('mobile hero title is lower and profile wording is consistent',()=>{
 const html=render(parseWorks(data),template,schema());
 assert.match(read('src/js/site.js'),/if \(W <= 760\)\s+ty \+= Math.max\(1, Math.round\(24 \/ cellPx\)\)/);
 assert.match(html,/>自称甲殻類クリエイター<\/span>/);
 assert.match(jsonld(html)['@graph'].find(x=>x['@type']==='Person').description,/^自称甲殻類クリエイター。/);
});


test('contact links have no dotted underline decoration',()=>{
 const css=read('src/css/site.css');
 assert.match(css,/\.s72:not\(#__static\):not\(#__static\):not\(#__static\)\{[^}]*background:none\}/);
 assert.match(css,/a\.xdm\{[^}]*background:none!important/);
 assert.ok(!css.includes('background-image:radial-gradient(circle,currentColor 40%,transparent 55%)'));
});

test('mobile sea artwork runs at 30fps and pauses when hidden or offscreen',()=>{
 const js=read('src/js/site.js'),vm=require('node:vm');
 const source=js.slice(js.indexOf('            const mobileInterval ='),js.indexOf('            const refresh =',js.indexOf('            const mobileInterval =')));
 const simulate=(calm,phone)=>{
  let id=0, draws=[], tasks=new Map();
  const context={document:{hidden:false},L:{phone},shown:true,live:false,calm,renderMobile:t=>draws.push(t),paint:t=>draws.push(t),requestAnimationFrame:f=>{tasks.set(++id,f);return id;},cancelAnimationFrame:i=>tasks.delete(i)};
  vm.createContext(context);vm.runInContext(source+'\nthis.kick=kick;this.stop=stop;',context);
  const step=ms=>{const batch=[...tasks.values()];tasks.clear();for(const f of batch)f(ms);};
  return {context,draws,tasks,step};
 };
 const a=simulate(false,true);a.context.kick();
 for(let i=0;i<60;i++)a.step(i*1000/60);
 assert.equal(a.draws.length,30);assert.ok(a.draws.at(-1)>.9);
 a.context.document.hidden=true;a.step(1000);assert.equal(a.tasks.size,0);assert.equal(a.draws.length,30);
 a.context.document.hidden=false;a.context.kick();a.step(5000);assert.equal(a.draws.length,31);assert.equal(a.draws[30],a.draws[29]);
 a.context.shown=false;a.step(5017);assert.equal(a.tasks.size,0);
 const b=simulate(true,true);b.context.kick();b.step(0);b.step(40);assert.deepEqual(b.draws,[0]);assert.equal(b.tasks.size,0);
 const c=simulate(false,false);c.context.kick();for(let i=0;i<60;i++)c.step(i*1000/60);assert.equal(c.draws.length,60);
 assert.match(js,/for \(let i = first; i <= last; i\+\+\)/);
 assert.match(js,/if \(bottom <= top\)\s+return;/);
 assert.match(js,/document\.addEventListener\('visibilitychange'/);
 assert.match(js,/K = phone \? 0 :/);
});


test('mobile Works category scroller extends to both viewport edges',()=>{
 const css=read('src/css/site.css');
 assert.match(css,/\.pills\{flex:0 0 calc\(100% \+ 40px\);min-width:0;max-width:calc\(100% \+ 40px\);justify-content:flex-start;flex-wrap:nowrap!important;overflow-x:auto;margin:18px -20px 0!important;padding:0 20px!important;scrollbar-width:none\}/);
 assert.match(css,/\.pills li\{flex:none\}/);
});

test('social profiles, hero handle, contact link and metadata use the new account ID',()=>{
 const html=render(parseWorks(data),template,schema());
 const person=jsonld(html)['@graph'].find(x=>x['@type']==='Person');
 assert.equal(person.alternateName,'ebii_net');
 for(const url of ['https://x.com/ebii_net','https://www.youtube.com/@ebii_net','https://www.instagram.com/ebii_net','https://www.tiktok.com/@ebii_net','https://note.com/ebii_net','https://zenn.dev/abshrimp','https://github.com/abshrimp','https://www.nicovideo.jp/user/117623168/video']){
  assert.ok(html.includes(`href="${url}"`));assert.ok(person.sameAs.includes(url));
 }
 assert.equal(person.sameAs.length,8);
 assert.equal((html.match(/class="sn rv"/g)||[]).length,8);
 assert.match(html,/class="sub">@ebii_net</);
 assert.match(html,/name="twitter:site" content="@ebii_net"/);
 assert.match(html,/name="twitter:creator" content="@ebii_net"/);
 assert.match(html,/class="xdm s74" href="https:\/\/x\.com\/ebii_net"/);
 assert.doesNotMatch(html,/abshrimp3/i);
 assert.match(read('src/css/site.css'),/grid-template-columns:repeat\(8,minmax\(0,76px\)\)/);
 assert.match(read('src/css/site.css'),/\.snsg\{grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
});

test('OGP capture is standalone and uses the shared atlas at 1200x630',()=>{
 const html=read('ogp.html');
 assert.match(html,/#capture\s*\{[^}]*width: 1200px; height: 630px/);
 assert.match(html,/<canvas[^>]*width="1200" height="630"/);
 assert.match(html,/atlas\.src = 'src\/img\/led-atlas\.webp'/);
 assert.ok(fs.existsSync(path.join(__dirname,'src/img/led-atlas.webp')));
 assert.doesNotMatch(html,/<(?:iframe|header|nav)\b|dist\/index\.html/);
 assert.doesNotMatch(html,/requestAnimationFrame|setInterval/);
 assert.ok(!fs.existsSync(path.join(__dirname,'dist/ogp.html')));
});


test('build generates a 1200x630 PNG and excludes the capture page',()=>{
 const {verifyPNG}=require('./render-ogp.cjs');
 const png=path.join(__dirname,'dist/ogp.png');
 verifyPNG(fs.readFileSync(png));
 assert.ok(!fs.existsSync(path.join(__dirname,'dist/ogp.html')));
 const workflow=read('.github/workflows/build.yml');
 assert.ok(workflow.indexOf('npx playwright install --with-deps chromium')<workflow.indexOf('npm run build'));
 assert.match(read('src/index.html'),/property="og:image" content="https:\/\/ebii\.net\/ogp\.png"/);
});
