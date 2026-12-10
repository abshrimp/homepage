const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const {createHash}=require('node:crypto');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const acorn = require('acorn');
const {renderOGP} = require('./render-ogp.cjs');
const ROOT = __dirname, SRC = path.join(ROOT, 'src'), DIST = path.join(ROOT, 'dist');
const CATS = {music:'Music',dev:'Development',travel:'Travel',other:'Other Works'};
const FIELDS = ['title','subtitle','description','url','image'];
const REQUIRED = ['title','description','url'];
const SITE = 'https://ebii.net/';
const esc = s => String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read = f=>fs.readFileSync(f,'utf8');
function validateURL(value, local=false) {
  if (local && /^(?:img|thumbnails)\/[\w./-]+$/u.test(value) && !value.split('/').includes('..')) {
    return Boolean(fs.statSync(path.join(SRC,value),{throwIfNoEntry:false})?.isFile());
  }
  let u; try {u=new URL(value)} catch {throw Error(`不正なURL: ${value}`)}
  if (!['https:','http:'].includes(u.protocol)||u.username||u.password) throw Error(`HTTP(S)のURLを指定してください: ${value}`);
  return true;
}
function parseWorks(input, {onMissingImage=()=>{}}={}) {
  const groups=Object.fromEntries(Object.keys(CATS).map(k=>[k,[]]));
  let category, entry={}, start=0;
  function flush(){
    if(!Object.keys(entry).length) return;
    if(!category) throw Error(`works.txt:${start}: カテゴリーがありません`);
    for(const k of REQUIRED) if(!entry[k]) throw Error(`works.txt:${start}: ${k} がありません`);
    try {
      validateURL(entry.url);
      if(entry.image && !validateURL(entry.image,true)) {
        onMissingImage(`works.txt:${start}: 画像が見つかりません: src/${entry.image}（画像なしで掲載）`);
        delete entry.image;
      }
    } catch(e){throw Error(`works.txt:${start}: ${e.message}`)}
    groups[category].push(entry);entry={};
  }
  for(const [i,raw] of input.replace(/^\uFEFF/,'').split(/\r?\n/).entries()) {
    const line=raw.trim(); if(line.startsWith('#'))continue;
    if(!line){flush();continue;}
    const section=line.match(/^\[(.+)\]$/);
    if(section){flush();category=Object.keys(CATS).find(k=>CATS[k]===section[1]);if(!category)throw Error(`works.txt:${i+1}: 不明なカテゴリー ${section[1]}`);continue;}
    const m=line.match(/^([a-z]+)\s*=\s*(.*)$/);
    if(!m||!FIELDS.includes(m[1]))throw Error(`works.txt:${i+1}: 不明な項目 ${line}`);
    if(Object.hasOwn(entry,m[1]))throw Error(`works.txt:${i+1}: ${m[1]} が重複。作品の間に空行を入れてください`);
    if(!Object.keys(entry).length)start=i+1;
    entry[m[1]]=m[2];
  }
  flush();return groups;
}
function cards(entries){
  const gridClass=entries.length>=3?'s47':entries.length===2?'s39':'s49';
  return `<ul class="cards ${gridClass}">${entries.map((w,i)=>`<li class="wk rv ${['s40','s46','s48'][i%3]}"><a class="work-link" href="${esc(w.url)}" rel="noopener" target="_blank">${w.image?`<img src="${esc(w.image)}" alt="${esc(w.title)} のサムネイル" loading="lazy" decoding="async" class="s41">`:``}<div class="wkb s42"><h4 class="s43">${esc(w.title)}${w.subtitle?`<span class="s44">${esc(w.subtitle)}</span>`:''}</h4><p class="s45">${esc(w.description)}</p></div></a></li>`).join('')}</ul>`;
}
function render(groups,template,schema){
  const items=Object.values(groups).flat();
  schema['@graph'].push({'@type':'ItemList','@id':SITE+'#works-list',name:'Works',numberOfItems:items.length,itemListElement:items.map((w,i)=>({'@type':'ListItem',position:i+1,item:{'@type':'CreativeWork',name:[w.title,w.subtitle].filter(Boolean).join(' '),url:w.url,description:w.description,...(w.image?{image:new URL(w.image,SITE).href}:{})}}))});
  return template.replace(/<!--CATEGORY:(\w+)-->([\s\S]*?)<!--\/CATEGORY:\1-->/g,(_,k,body)=>groups[k].length?body:'').replace(/\{\{(schema|count:\w+|cards:\w+)\}\}/g,(_,key)=>{
    if(key==='schema')return JSON.stringify(schema).replace(/</g,'\\u003c');
    const [type,k]=key.split(':');return type==='count'?String(groups[k].length):cards(groups[k]);
  });
}
function optional(name){try{return require(name)}catch(e){if(e.code==='MODULE_NOT_FOUND')return null;throw e}}
// Dependency-light fallback: only remove trivia between real JS tokens, and verify AST equivalence.
function compactJS(code){
  const opts={ecmaVersion:'latest',sourceType:'script'};
  const tokens=[...acorn.tokenizer(code,opts)].filter(t=>t.type.label!=='eof');
  const norm=(tree)=>JSON.stringify(tree,(k,v)=>['start','end','raw'].includes(k)?undefined:typeof v==='bigint'?`${v}n`:v);
  const original=norm(acorn.parse(code,opts));
  for(const aggressive of [true,false]){
    let out='',prev;
    for(const tok of tokens){
      const raw=code.slice(tok.start,tok.end);
      if(prev){const gap=code.slice(prev.end,tok.start),last=code[prev.end-1],first=raw[0];
        if(gap){if(/[\r\n\u2028\u2029]/u.test(gap)&&!aggressive)out+='\n';
        else if(!aggressive || (/[\w$\u0080-\uffff]/u.test(last)&&/[\w$\u0080-\uffff]/u.test(first)) || (last==='+'&&first==='+') || (last==='-'&&first==='-') || (last==='/'&&['/','*'].includes(first)) || (/\d/.test(last)&&first==='.'))out+=' ';
        else if(/[\r\n\u2028\u2029]/u.test(gap)&&['return','throw','break','continue','yield','async'].includes(code.slice(prev.start,prev.end)))out+='\n';}
      }
      out+=raw;prev=tok;
    }
    try{if(norm(acorn.parse(out,opts))===original)return out}catch{}
  }
  return code;
}
function compactHTML(html){
  // The source contains no whitespace-sensitive pre/textarea elements or inline JS/CSS.
  // Keep inline text separation intact. Avoid altering SVG attributes or text contents.
  return html.replace(/<!--(?!\[if)[\s\S]*?-->/g,'').replace(/\r?\n[\t ]*/g,' ').replace(/>\s+(?=<\/?(?:html|head|body|meta|link|script|section|main|ul|li|header|footer|nav|div|h[1-6])\b)/gi,'>').trim();
}
async function build({precompress=true,forceFallback=false}={}){
  const groups=parseWorks(read(path.join(ROOT,'works.txt')),{onMissingImage:message=>console.warn(`[WARN] ${message}`)});
  const html=render(groups,read(path.join(SRC,'index.html')),JSON.parse(read(path.join(SRC,'schema.json'))));
  const terser=forceFallback?null:optional('terser'), htmlMin=forceFallback?null:optional('html-minifier-terser'), CleanCSS=forceFallback?null:optional('clean-css');
  const tmp=fs.mkdtempSync(path.join(ROOT,'.dist-'));
  try{
    for(const f of ['robots.txt','sitemap.xml'])fs.copyFileSync(path.join(SRC,f),path.join(tmp,f));
    for(const d of ['img','thumbnails']){
      const source=path.join(SRC,d);
      if(fs.existsSync(source))fs.cpSync(source,path.join(tmp,d),{recursive:true,filter:f=>path.basename(f)!=='.gitkeep'});
    }
    for(const f of ['favicon.ico','apple-touch-icon.png'])if(fs.existsSync(path.join(SRC,f)))fs.copyFileSync(path.join(SRC,f),path.join(tmp,f));
    for(const d of ['css','js'])fs.mkdirSync(path.join(tmp,d));
    // Preserve the opening source artwork verbatim, even with removeComments enabled.
    const openingComment=html.match(/^<!doctype html>\s*(<!--[\s\S]*?-->)\s*/i);
    const body=openingComment?html.replace(openingComment[0],'<!DOCTYPE html>\n'):html;
    const minHtml=htmlMin?await htmlMin.minify(body,{collapseWhitespace:true,conservativeCollapse:true,removeComments:true,removeAttributeQuotes:true,keepClosingSlash:true}):compactHTML(body);
    const finalHtml=openingComment?minHtml.replace(/^<!doctype html>\s*/i,()=>`<!DOCTYPE html>\n${openingComment[1]}\n`):minHtml;
    fs.writeFileSync(path.join(tmp,'index.html'),finalHtml);
    const css=read(path.join(SRC,'css/site.css'));
    if(CleanCSS){const result=new CleanCSS({level:1,rebase:false}).minify(css);if(result.errors.length)throw Error(result.errors.join('\n'));fs.writeFileSync(path.join(tmp,'css/site.css'),result.styles)}else fs.writeFileSync(path.join(tmp,'css/site.css'),css.trim());
    for(const f of ['boot.js','site.js']){
      const code=read(path.join(SRC,'js',f));
      const out=terser?(await terser.minify(code,{compress:{passes:3},mangle:true,format:{comments:false}})).code:compactJS(code);
      if(!out)throw Error(`${f}: minify failed`);
      fs.writeFileSync(path.join(tmp,'js',f),out);
      const check=spawnSync(process.execPath,['--check',path.join(tmp,'js',f)],{encoding:'utf8'});if(check.status!==0)throw Error(check.stderr);
    }
    // Use content-addressed physical filenames, not query strings.
    const indexPath=path.join(tmp,'index.html');
    let stamped=read(indexPath);
    for(const asset of ['css/site.css','js/boot.js','js/site.js']){
      const hash=createHash('sha256').update(fs.readFileSync(path.join(tmp,asset))).digest('hex').slice(0,12);
      const ext=path.extname(asset), filename=asset.slice(0,-ext.length)+'.'+hash+ext;
      fs.renameSync(path.join(tmp,asset),path.join(tmp,filename));
      stamped=stamped.replaceAll(asset,filename);
    }
    fs.writeFileSync(indexPath,stamped);
    await renderOGP(path.join(tmp,'ogp.png'));
    const files=fs.readdirSync(tmp,{recursive:true}).map(f=>path.join(tmp,f)).filter(f=>fs.statSync(f).isFile());
    let raw=0,br=0;
    for(const f of files){const b=fs.readFileSync(f);raw+=b.length;
      if(/\.(html|css|js|svg|xml|txt)$/i.test(f)){
        const compressed=zlib.brotliCompressSync(b,{params:{[zlib.constants.BROTLI_PARAM_QUALITY]:11,[zlib.constants.BROTLI_PARAM_MODE]:zlib.constants.BROTLI_MODE_TEXT}});br+=compressed.length;
        if(precompress){fs.writeFileSync(f+'.br',compressed);fs.writeFileSync(f+'.gz',zlib.gzipSync(b,{level:9}));}
      }else br+=b.length;
    }
    // Only replace dist once the entire build has succeeded.
    fs.rmSync(DIST,{recursive:true,force:true});fs.renameSync(tmp,DIST);
    console.log(`Built ${Object.values(groups).flat().length} works / ${files.length} files: ${(raw/1024).toFixed(1)} KiB, Brotli estimate ${(br/1024).toFixed(1)} KiB (external resources excluded).`);
    console.log(`Minifiers: JS=${terser?'Terser':'Acorn (AST checked)'}, HTML=${htmlMin?'html-minifier-terser':'conservative'}, CSS=${CleanCSS?'clean-css':'already compact'}`);
    if(!terser||!htmlMin||!CleanCSS) console.log('Optional minifiers unavailable; npm install enables full minification.');
    return {raw,br};
  }catch(e){fs.rmSync(tmp,{recursive:true,force:true});throw e}
}
if(require.main===module)build({precompress:!process.argv.includes('--no-precompress')}).catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={parseWorks,render,compactJS,build};
