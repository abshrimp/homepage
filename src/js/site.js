window.makeWarp = (src) => {
    const w = src.width, h = src.height;
    const sd = src.getContext('2d').getImageData(0, 0, w, h).data;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const oc = out.getContext('2d'), od = oc.createImageData(w, h), D = od.data;
    const cl = v => Math.max(0, Math.min(1, v));
    const ss = v => v * v * (3 - 2 * v);
    const WH = new Float32Array(w * h), WL = new Float32Array(w * h), WB = new Float32Array(w * h);
    const DH = new Float32Array(w * h), DB = new Float32Array(w * h);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const i = y * w + x;
            const dh = Math.hypot(x - 63, y - 16), db = Math.hypot(x - 62, y - 43);
            DH[i] = dh;
            DB[i] = db;
            WH[i] = (x >= 49 && y <= 29) ? ss(cl((dh - 6) / 16)) * cl((29 - y) / 4) : 0;
            WL[i] = (x >= 20 && x < 57 && y >= 9 && y <= 23) ? ss(cl((55 - x) / 28)) * cl((23.5 - y) / 3) : 0;
            WB[i] = (y >= 47 && x >= 38 && x <= 72) ? ss(cl((y - 47) / 9)) * ss(cl((db - 4) / 14)) : 0;
        }
    const px = (x, y, c) => {
        if (x < 0 || y < 0 || x >= w || y >= h)
            return 0;
        return sd[(y * w + x) * 4 + c];
    };
    return t => {
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
                const i = y * w + x, wh = WH[i], wl = WL[i], wb = WB[i];
                let sx = x, sy = y;
                if (wh || wl || wb) {
                    const dx = wh * (1.05 * Math.sin(DH[i] * .42 - t * 1.5) + .3 * Math.sin(y * .5 - t * 1))
                        + wb * 1.4 * Math.sin(DB[i] * .33 - t * 1.9)
                        + wl * .3 * Math.sin((55 - x) * .2 - t * 1.3);
                    const dy = wh * .75 * Math.cos(DH[i] * .36 - t * 1.3)
                        + wl * 1.3 * Math.sin((55 - x) * .27 - t * 2)
                        + wb * .5 * Math.cos(DB[i] * .3 - t * 1.6);
                    sx = x - dx;
                    sy = y - dy;
                }
                const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
                let r = 0, g = 0, b = 0, a = 0;
                for (let k = 0; k < 4; k++) {
                    const xx = x0 + (k & 1), yy = y0 + (k >> 1);
                    const wt = ((k & 1) ? fx : 1 - fx) * ((k >> 1) ? fy : 1 - fy);
                    const al = px(xx, yy, 3) * wt;
                    r += px(xx, yy, 0) * al;
                    g += px(xx, yy, 1) * al;
                    b += px(xx, yy, 2) * al;
                    a += al;
                }
                const o = i * 4;
                if (a > 0) {
                    D[o] = r / a;
                    D[o + 1] = g / a;
                    D[o + 2] = b / a;
                    D[o + 3] = a;
                }
                else {
                    D[o] = D[o + 1] = D[o + 2] = D[o + 3] = 0;
                }
            }
        oc.putImageData(od, 0, 0);
        return out;
    };
};
const LED = { "P": 6, "GW": 279, "GH": 157, "base": { "ax": 0, "ay": 0, "w": 279, "h": 157 }, "sp": { "bub": { "x": 152, "y": 17, "w": 32, "h": 59, "ax": 0, "ay": 157 }, "j1": { "x": 241, "y": 50, "w": 32, "h": 44, "ax": 32, "ay": 157 }, "j2": { "x": 223, "y": 93, "w": 19, "h": 27, "ax": 64, "ay": 157 }, "j3": { "x": 202, "y": 115, "w": 15, "h": 18, "ax": 83, "ay": 157 }, "f1": { "x": 66, "y": 96, "w": 17, "h": 10, "ax": 98, "ay": 157 }, "f2": { "x": 51, "y": 102, "w": 17, "h": 9, "ax": 115, "ay": 157 }, "f3": { "x": 78, "y": 107, "w": 15, "h": 8, "ax": 132, "ay": 157 }, "girl": { "x": 113, "y": 58, "w": 85, "h": 65, "ax": 147, "ay": 157 }, "title": { "x": 27, "y": 56, "w": 89, "h": 11 } } };
let ledImagePromise;
function getLEDImages() {
    if (!ledImagePromise)
        ledImagePromise = new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
                const cut = v => { const c = document.createElement('canvas'); c.width = v.w; c.height = v.h; c.getContext('2d').drawImage(img, v.ax, v.ay, v.w, v.h, 0, 0, v.w, v.h); return c; };
                const sprites = {};
                for (const [k, v] of Object.entries(LED.sp))
                    sprites[k] = { ...v, ...(k === 'title' ? {} : { c: cut(v) }) };
                resolve({ base: cut(LED.base), sprites });
            };
            img.onerror = reject;
            img.src = 'img/led-atlas.webp';
        });
    return ledImagePromise;
}
// Keep the depth meter working even when the LED atlas or WebGL cannot load.
(() => {
        const dep = document.getElementById('viewport-depth'), num = dep.querySelector('.dv'), hero = document.getElementById('hero'), sea = document.querySelector('.sea');
        const stops = [['profile', 200], ['works', 120], ['guideline', 10], ['contact', 0]]
            .map(([id, m]) => [document.getElementById(id).nextElementSibling, m]);
        let last = "";
        const mobile = matchMedia('(max-width:760px)');
        const gl_ = [...document.querySelectorAll('.gnav a')];
        const upd = () => {
            const vh = innerHeight, mid = vh * .5;
            const ys = stops.map(([el]) => el.getBoundingClientRect().top + 7 * (parseFloat(sea.style.zoom) || 1));
            let m = 200;
            if (mid <= ys[0])
                m = 200;
            else if (mid >= ys[ys.length - 1])
                m = 0;
            else
                for (let i = 0; i < ys.length - 1; i++)
                    if (mid < ys[i + 1]) {
                        m = stops[i][1] + (stops[i + 1][1] - stops[i][1]) * (mid - ys[i]) / (ys[i + 1] - ys[i]);
                        break;
                    }
            if (scrollY + vh >= document.documentElement.scrollHeight - 4)
                m = 0;
            m = Math.max(0, Math.min(200, Math.round(m)));
            const label = String(m);
            if (label !== last) {
                num.textContent = label;
                last = label;
            }
            let cur = -1;
            ys.forEach((y, i) => { if (y < vh * .6)
                cur = i; });
            if (scrollY + vh >= document.documentElement.scrollHeight - 4)
                cur = ys.length - 1;
            gl_.forEach((a, i) => { a.classList.toggle('cur', i === cur); if (i === cur)
                a.setAttribute('aria-current', 'location');
            else
                a.removeAttribute('aria-current'); });
            dep.classList.toggle('lt', ys[2] < mid + 120);
            // Begin the mobile fade before the hero fully leaves the viewport.
            dep.classList.toggle('is-visible', hero.getBoundingClientRect().bottom <= (mobile.matches ? vh * .25 : 0) && scrollY > 0);
        };
        let pending = false;
        const queueUpdate = () => { if (!pending) {
            pending = true;
            requestAnimationFrame(() => { pending = false; upd(); });
        } };
        addEventListener('scroll', queueUpdate, { passive: true });
        addEventListener('resize', queueUpdate);
        if (document.fonts) document.fonts.ready.then(queueUpdate);
        addEventListener('load', queueUpdate, { once: true });
        if ('ResizeObserver' in window) {
            const ro = new ResizeObserver(queueUpdate);
            ro.observe(sea);
            ro.observe(hero);
        }
        upd();
})();
(async () => {
    const { P, GW, GH } = LED;
    const W0 = 1672, H0 = 941;
    const root = document.documentElement;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches || /[?&]still/.test(location.search);
    const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const { base, sprites: S } = await getLEDImages();
    const girlW = makeWarp(S.girl.c);
    const buf = mk(GW, GH), b = buf.getContext('2d');
    const tmp = mk(64, 80), tc = tmp.getContext('2d');
    let titlePos = { x: S.title.x, y: S.title.y, two: false };
    const SPLIT = 56;
    function compose(t) {
        b.globalCompositeOperation = 'source-over';
        b.globalAlpha = 1;
        b.imageSmoothingEnabled = true;
        b.drawImage(base, 0, 0);
        {
            const s = S.bub, o = (t * 3.4) % s.h;
            tc.clearRect(0, 0, tmp.width, tmp.height);
            tc.globalCompositeOperation = 'source-over';
            tc.drawImage(s.c, 0, -o);
            tc.drawImage(s.c, 0, s.h - o);
            const g = tc.createLinearGradient(0, 0, 0, s.h);
            g.addColorStop(0, 'rgba(0,0,0,0)');
            g.addColorStop(.12, '#000');
            g.addColorStop(.92, '#000');
            g.addColorStop(1, 'rgba(0,0,0,0)');
            tc.globalCompositeOperation = 'destination-in';
            tc.fillStyle = g;
            tc.fillRect(0, 0, s.w, s.h);
            b.drawImage(tmp, 0, 0, s.w, s.h, s.x + Math.sin(t * 1.3) * .4, s.y, s.w, s.h);
        }
        [['j1', 13.7, 1], ['j2', 8.7, .7], ['j3', 6.7, .5]].forEach(([k, bell, amp], i) => {
            const s = S[k], ph = i * 1.9, pulse = Math.sin(t * 1.7 + ph), bob = Math.sin(t * .8 + ph) * 1.6 * amp;
            for (let r = 0; r < s.h; r++) {
                let dx = 0, sc = 1;
                if (r <= bell)
                    sc = 1 + pulse * .05;
                else {
                    const dep = r - bell;
                    dx = Math.sin(dep * .35 - t * 2.2 + ph) * Math.min(1, dep / 8) * 1.1 * amp;
                }
                const w = s.w * sc;
                b.drawImage(s.c, 0, r, s.w, 1, s.x + (s.w - w) / 2 + dx, s.y + r + bob, w, 1);
            }
        });
        ['f1', 'f2', 'f3'].forEach((k, i) => {
            const s = S[k], span = GW + 40;
            let x = s.x + (t * 3.6) % span;
            if (x > GW + 4)
                x -= span;
            b.drawImage(s.c, x, s.y + Math.sin(t * 1.3 + i * 2) * .6);
        });
        {
            const s = S.girl, cx = 940 / P, cy = 545 / P;
            b.save();
            b.translate(cx, cy + Math.sin(t * .7) * 1.3);
            b.rotate(Math.sin(t * .45) * .03);
            b.drawImage(girlW(t), s.x - cx, s.y - cy);
            b.restore();
        }
    }
    const cv = document.getElementById('led');
    const gl = cv.getContext('webgl', { antialias: false, premultipliedAlpha: false });
    const vs = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
    const fs = `
  precision highp float;
  uniform sampler2D tex; uniform vec2 res, off, grid; uniform float scale, pitch, time, boot;
  vec3 cellCol(vec2 c){ return texture2D(tex, (c + .5) / grid).rgb; }
  float energy(vec3 c){ return clamp((dot(c, vec3(.35, .5, .15)) - .17) / .5, 0., 1.); }
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main(){
    vec2 px = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
    vec2 g = (px - off) / scale / pitch;          // 格子座標
    vec2 cell = floor(g); vec2 f = g - cell - .5;
    vec3 c = cellCol(cell);
    // 起動演出：上から順に、少しずつばらけて点灯する
    float th = cell.y / grid.y * .7 + hash(cell + 3.1) * .3;
    float on = smoothstep(th - .04, th, boot);
    c *= mix(.08, 1., on);
    c += vec3(.25, .55, .7) * (smoothstep(th - .06, th, boot) - smoothstep(th, th + .03, boot)) * step(boot, .999);
    float tw = .93 + .07 * sin(time * 1.4 - cell.y * .22 + cell.x * .04 + hash(cell) * 6.28);
    float e = energy(c) * tw;
    // 点の半径（セル幅に対する割合）：明るいほど大きい
    float r = mix(.2, .47, pow(e, .7));
    float aa = 1.1 / (scale * pitch);
    float d = length(f);
    float dotMask = 1. - smoothstep(r - aa, r + aa, d);
    // 点の色：暗いセルは消灯した LED のような沈んだ青
    float m = max(max(c.r, c.g), c.b);
    vec3 lit = min(c * (1.05 + .6 * e), vec3(1.));
    vec3 core = mix(lit, vec3(1.), smoothstep(.75, 1., e) * (1. - smoothstep(0., r, d)) * .5);
    // 周囲のセルからのにじみ
    vec3 glow = vec3(0.);
    for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
      vec2 n = cell + vec2(float(i), float(j));
      vec3 cc = cellCol(n); float ee = energy(cc);
      vec2 dv = g - (n + .5);
      glow += cc * ee * ee * exp(-dot(dv, dv) * 1.1);
    }
    vec3 panel = c * .78;
    vec3 col = mix(panel, core, dotMask) + glow * .1;
    gl_FragColor = vec4(col, 1.);
  }`;
    function sh(type, src) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
            throw gl.getShaderInfoLog(s);
        return s;
    }
    let uRes, uOff, uGrid, uScale, uPitch, uTime, uBoot;
    const fallback = gl ? null : cv.getContext('2d');
    if (gl) {
        const pr = gl.createProgram();
        gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs));
        gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs));
        gl.linkProgram(pr);
        gl.useProgram(pr);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(pr, 'p');
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(p => gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST));
        [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(p => gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE));
        const U = n => gl.getUniformLocation(pr, n);
        uRes = U('res'), uOff = U('off'), uGrid = U('grid'), uScale = U('scale'), uPitch = U('pitch'), uTime = U('time'), uBoot = U('boot');
    }
    let W, H, dpr, s, ox, oy;
    function resize() {
        const nw = innerWidth, nh = cv.clientHeight, nd = Math.min(devicePixelRatio || 1, nw <= 760 ? 1.25 : 2);
        if (W === nw && H === nh && dpr === nd)
            return;
        W = nw;
        H = nh;
        dpr = nd;
        cv.width = Math.round(W * dpr);
        cv.height = Math.round(H * dpr);
        if (gl)
            gl.viewport(0, 0, cv.width, cv.height);
        s = Math.max(W / W0, H / H0);
        ox = Math.min(0, Math.max(W - W0 * s, W * .5 - 960 * s));
        oy = (H - H0 * s) * .5;
        const cellPx = P * s;
        ox = Math.round(ox / cellPx) * cellPx;
        oy = Math.round(oy / cellPx) * cellPx;
        root.style.setProperty('--u', Math.max(.62, Math.min(s, W / 900, 1.6)));
        const visL = -ox / s / P, visR = (W - ox) / s / P, visT = -oy / s / P;
        const two = S.title.w > (visR - visL) * .88;
        const tw = two ? SPLIT : S.title.w;
        let tx = S.title.x, ty = S.title.y;
        if (tx < visL + 2 || tx + tw > visR - 2)
            tx = Math.round(Math.max(visL + (visR - visL) * .08, Math.min(tx, visR - tw - 2)));
        if (W < H)
            ty = Math.round(visT + 17);
        // Keep the mobile title aligned to the LED grid, about 24 CSS px lower.
        if (W <= 760)
            ty += Math.max(1, Math.round(24 / cellPx));
        titlePos = { x: tx, y: ty, two };
        root.classList.toggle('t2', two);
        const dx = (tx - S.title.x) * P, dy = (ty - S.title.y) * P;
        root.style.setProperty('--sy', two ? (S.title.h + 3) * P * s + 'px' : '0px');
        root.style.setProperty('--s', s);
        root.style.setProperty('--tx', (ox + (165 + dx) * s) + 'px');
        root.style.setProperty('--ty', (oy + (340 + dy) * s) + 'px');
    }
    let t0 = null, visible = true, looping = false, lastPaint = -Infinity;
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !looping && !still) {
        looping = true;
        requestAnimationFrame(frame);
    } })
        .observe(document.getElementById('hero'));
    function frame(ms) {
        if (t0 === null)
            t0 = ms;
        if (!visible && !still) {
            looping = false;
            return;
        }
        looping = true;
        if (!still && W <= 760 && ms - lastPaint < 30) {
            requestAnimationFrame(frame);
            return;
        }
        lastPaint = ms;
        const t = still ? 0 : (ms - t0) / 1000;
        compose(t);
        if (gl) {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, buf);
            gl.uniform2f(uRes, cv.width, cv.height);
            gl.uniform2f(uOff, ox * dpr, oy * dpr);
            gl.uniform2f(uGrid, GW, GH);
            gl.uniform1f(uScale, s * dpr);
            gl.uniform1f(uPitch, P);
            gl.uniform1f(uTime, t);
            gl.uniform1f(uBoot, still ? 1 : Math.min(1, t / 1.1));
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        else if (fallback) {
            fallback.imageSmoothingEnabled = false;
            fallback.fillStyle = '#011a5c';
            fallback.fillRect(0, 0, cv.width, cv.height);
            fallback.drawImage(buf, ox * dpr, oy * dpr, GW * P * s * dpr, GH * P * s * dpr);
        }
        if (!still)
            requestAnimationFrame(frame);
    }
    addEventListener('resize', () => { resize(); if (still)
        requestAnimationFrame(frame); });
    resize();
    looping = true;
    requestAnimationFrame(frame);
})();
(() => {
    const body = document.body, btn = document.getElementById('menuBtn'), hdr = document.getElementById('hdr');
    const setMenu = open => {
        body.classList.toggle('nav-open', open);
        btn.classList.toggle('open', open);
        btn.setAttribute('aria-expanded', open);
        btn.setAttribute('aria-label', open ? 'メニューを閉じる' : 'メニューを開く');
        if (open)
            setTimeout(() => document.querySelector('#nav a').focus(), 60);
    };
    btn.addEventListener('click', () => setMenu(!body.classList.contains('nav-open')));
    document.querySelectorAll('#nav a').forEach(a => a.addEventListener('click', () => setMenu(false)));
    addEventListener('keydown', e => { if (e.key === 'Escape' && body.classList.contains('nav-open')) {
        setMenu(false);
        btn.focus();
    } });
    const onScroll = () => hdr.classList.toggle('scrolled', scrollY > innerHeight * .6);
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    const sea = document.querySelector('.sea'), mask = document.querySelector('.seamask'), sbg = document.querySelector('.seabg');
    const guide = document.getElementById('guideline').closest('section');
    const orig = { bg: getComputedStyle(sea).backgroundImage, sbg: getComputedStyle(sbg).backgroundImage, m: getComputedStyle(mask).maskImage || getComputedStyle(mask).webkitMaskImage };
    const moving = [...document.querySelectorAll('.bob, .rays')].map(el => [el, parseFloat(getComputedStyle(el).top)]);
    const GD = 3046;
    const apply = () => {
        const w = document.documentElement.clientWidth, phone = w <= 760;
        sea.style.zoom = phone ? '' : Math.min(1, w / 1440);
        if (!phone) {
            sea.style.backgroundImage = orig.bg;
            sbg.style.backgroundImage = orig.sbg;
            mask.style.maskImage = orig.m;
            mask.style.webkitMaskImage = orig.m;
            moving.forEach(([el, y]) => el.style.top = y + 'px');
            return;
        }
        const G = guide.getBoundingClientRect().top - sea.getBoundingClientRect().top;
        const f = y => y <= GD ? y * G / GD : y - GD + G;
        const map = (str, off) => str.replace(/(-?\d+(?:\.\d+)?)px/g, (_, n) => (f(+n - off) + off).toFixed(1) + 'px');
        sea.style.backgroundImage = map(orig.bg, 900);
        sbg.style.backgroundImage = map(orig.sbg, 900);
        const mm = map(orig.m, 0);
        mask.style.maskImage = mm;
        mask.style.webkitMaskImage = mm;
        moving.forEach(([el, y]) => el.style.top = f(y).toFixed(0) + 'px');
    };
    const onLayoutResize = fn => {
        let width = document.documentElement.clientWidth;
        addEventListener('resize', () => {
            const next = document.documentElement.clientWidth;
            if (next <= 760 && next === width)
                return;
            width = next;
            fn();
        });
    };
    apply();
    onLayoutResize(apply);
    document.fonts && document.fonts.ready.then(apply);
    const startSeaArt = () => {
        const fx = document.querySelector('.fxdots');
        const gl = fx.getContext('webgl', { antialias: false, premultipliedAlpha: true, alpha: true });
        const CR = [{ "k": "j3", "side": "l", "p": 2.0, "y": 280, "o": 0.8 }, { "k": "f2", "side": "l", "p": 4.0, "y": 630, "o": 0.75 }, { "k": "j2", "side": "r", "p": 9.0, "y": 1160, "o": 1.0 }, { "k": "f1", "side": "r", "p": 21.0, "y": 1520, "o": 0.85 }, { "k": "j1", "side": "l", "p": 60.0, "y": 2090, "o": 1.0 }, { "k": "f3", "side": "l", "p": 40.0, "y": 2660, "o": 0.85 }, { "k": "f1", "side": "l", "p": 74.0, "y": 2700, "o": 0.7 }, { "k": "f2", "side": "r", "p": 10.0, "y": 3020, "o": 1.0 }, { "k": "f3", "side": "r", "p": 22.0, "y": 3140, "o": 0.85 }, { "k": "f1", "side": "r", "p": 5.0, "y": 3240, "o": 0.7 }, { "k": "j3", "side": "r", "p": 2.0, "y": 820, "o": 0.7 }, { "k": "bub", "side": "l", "p": 54, "y": 60, "o": 0.9 }, { "k": "bub", "side": "r", "p": 13, "y": 930, "o": 0.85 }, { "k": "bub", "side": "l", "p": 1, "y": 1500, "o": 0.7 }, { "k": "bub", "side": "r", "p": 7, "y": 2520, "o": 0.8 }, { "k": "bub", "side": "l", "p": 44, "y": 1990, "o": 0.75 }, { "k": "f2", "side": "r", "p": 30, "y": 1290, "o": 0.9 }, { "k": "f3", "side": "l", "p": 70, "y": 1890, "o": 0.9 }, { "k": "f1", "side": "l", "p": 64, "y": 2470, "o": 0.85 }, { "k": "f2", "side": "l", "p": 76, "y": 2840, "o": 0.8 }, { "k": "f3", "side": "l", "p": 18, "y": 700, "o": 0.8 }, { "k": "girl", "side": "r", "p": 7, "y": 3790, "o": 1, "sz": 0.62, "py": 4235, "psz": 0.5 }, { "k": "spark", "side": "l", "p": 0, "y": 3712, "o": 1 }];
        const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || /[?&]still/.test(location.search);
        if (gl) {
            const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
            const vs = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
            const fs = `
      precision highp float;
      uniform sampler2D tex; uniform vec2 res, off, grid; uniform float cs, time;
      vec4 cellC(vec2 c){ return texture2D(tex, (c + .5) / grid); }
      float energy(vec3 c){ return clamp((dot(c, vec3(.35, .5, .15)) - .17) / .5, 0., 1.); }
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec2 px = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
        vec2 g = (px - off) / cs;
        vec2 cell = floor(g); vec2 f = g - cell - .5;
        vec4 C = cellC(cell); vec3 c = C.rgb;
        float tw = .93 + .07 * sin(time * 1.4 - cell.y * .22 + cell.x * .04 + hash(cell) * 6.28);
        float e = energy(c) * tw;
        float r = mix(.2, .47, pow(e, .7));
        float aa = 1.1 / cs;
        float d = length(f);
        float dm = 1. - smoothstep(r - aa, r + aa, d);
        vec3 lit = min(c * (1.05 + .6 * e), vec3(1.));
        vec3 core = mix(lit, vec3(1.), smoothstep(.75, 1., e) * (1. - smoothstep(0., r, d)) * .5);
        vec3 glow = vec3(0.);
        for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
          vec2 n = cell + vec2(float(i), float(j));
          vec4 cc = cellC(n); float ee = energy(cc.rgb);
          vec2 dv = g - (n + .5);
          glow += cc.rgb * cc.a * ee * ee * exp(-dot(dv, dv) * 1.1);
        }
        float a = dm * C.a;
        vec3 gl3 = glow * .1;
        gl_FragColor = vec4(core * a + gl3, clamp(a + max(gl3.r, max(gl3.g, gl3.b)), 0., 1.));
      }`;
            const sh = (type, src) => {
                const s = gl.createShader(type);
                gl.shaderSource(s, src);
                gl.compileShader(s);
                if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
                    throw gl.getShaderInfoLog(s);
                return s;
            };
            const pr = gl.createProgram();
            gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs));
            gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs));
            gl.linkProgram(pr);
            gl.useProgram(pr);
            gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
            const loc = gl.getAttribLocation(pr, 'p');
            gl.enableVertexAttribArray(loc);
            gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
            const tex = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, tex);
            [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(p => gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST));
            [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(p => gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE));
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            const U = n => gl.getUniformLocation(pr, n);
            const uRes = U('res'), uOff = U('off'), uGrid = U('grid'), uCs = U('cs'), uTime = U('time');
            const S = {};
            let buf = mk(1, 1), b = buf.getContext('2d');
            const tmp = mk(64, 80), tc = tmp.getContext('2d');
            let L = null;
            const layout = () => {
                const w = document.documentElement.clientWidth, phone = w <= 760, z = phone ? 1 : Math.min(1, w / 1440);
                const hs = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--s')) || 1;
                const cell = Math.max(4.5, 6 * hs);
                const r = sea.getBoundingClientRect(), Hd = r.height / z, Wd = phone ? w : Math.max(1440, w / z);
                const G = (guide.getBoundingClientRect().top - r.top) / z;
                const f = y => !phone ? y : y <= 3046 ? y * G / 3046 : y - 3046 + G;
                const k = phone ? .7 : 1.35;
                const items = CR.map((c, i) => {
                    const s = S[c.k];
                    if (!s)
                        return null;
                    const kk = k * ((phone && c.psz) || c.sz || 1), wd = (c.k === 'spark' ? 0 : s.w * kk * cell / z);
                    const x = c.side === 'l' ? c.p / 100 * Wd : Wd * (1 - c.p / 100) - wd;
                    const yd = f(phone && c.py ? c.py : c.y), K = phone ? 0 : (window.__parK || 0);
                    const fadePC = phone || c.k === 'girl' || c.k === 'spark' ? 1 : .4;
                    return { ...c, o: c.o * fadePC, s, kk, x, y: yd * (1 - K) + K * innerHeight / 2 / z, ph: i * 1.7, w: c.k === 'spark' ? Wd : 0 };
                }).filter(Boolean);
                document.querySelector('.seabg').style.setProperty('--d', (cell / z).toFixed(3) + 'px');
                L = { z, cell, k, items, phone, Hd };
            };
            const fade = (h) => {
                const g = tc.createLinearGradient(0, 0, 0, h);
                g.addColorStop(0, 'rgba(0,0,0,0)');
                g.addColorStop(.12, '#000');
                g.addColorStop(.92, '#000');
                g.addColorStop(1, 'rgba(0,0,0,0)');
                return g;
            };
            const compose = (t, R0, rows, cols) => {
                const { z, cell } = L;
                if (buf.width !== cols || buf.height !== rows) {
                    buf = mk(cols, rows);
                    b = buf.getContext('2d');
                }
                b.clearRect(0, 0, cols, rows);
                b.imageSmoothingEnabled = true;
                for (const it of L.items) {
                    const s = it.s, k = it.kk, gx = it.x * z / cell, gy = it.y * z / cell - R0;
                    if (gy > rows + 4 || gy + s.h * k < -8)
                        continue;
                    b.globalAlpha = it.o;
                    if (it.k[0] === 'j') {
                        const bell = s.h * .31, pulse = Math.sin(t * 1.7 + it.ph), bob = Math.sin(t * .8 + it.ph) * 1.6;
                        for (let r = 0; r < s.h; r++) {
                            let dx = 0, sc = 1;
                            if (r <= bell)
                                sc = 1 + pulse * .05;
                            else {
                                const dep = r - bell;
                                dx = Math.sin(dep * .35 - t * 2.2 + it.ph) * Math.min(1, dep / 8) * 1.1;
                            }
                            const w = s.w * sc * k;
                            b.drawImage(s.c, 0, r, s.w, 1, gx + (s.w * k - w) / 2 + dx * k, gy + (r + bob) * k, w, k);
                        }
                    }
                    else if (it.k[0] === 'f') {
                        const span = 70, u = ((t * 3.2 + it.ph * 9) % span + span) % span;
                        b.globalAlpha = it.o * Math.min(1, u / 8, (span - u) / 8);
                        b.drawImage(s.c, gx - span / 2 + u, gy + Math.sin(t * 1.3 + it.ph) * .6, s.w * k, s.h * k);
                    }
                    else if (it.k === 'bub') {
                        const o = (t * 3.4 + it.ph * 5) % s.h;
                        tc.clearRect(0, 0, tmp.width, tmp.height);
                        tc.globalCompositeOperation = 'source-over';
                        tc.drawImage(s.c, 0, -o);
                        tc.drawImage(s.c, 0, s.h - o);
                        tc.globalCompositeOperation = 'destination-in';
                        tc.fillStyle = fade(s.h);
                        tc.fillRect(0, 0, s.w, s.h);
                        b.drawImage(tmp, 0, 0, s.w, s.h, gx + Math.sin(t * 1.3 + it.ph) * .4, gy, s.w * k, s.h * k);
                    }
                    else if (it.k === 'girl') {
                        b.save();
                        const cx = gx + s.w * k / 2, cy = gy + s.h * k / 2 + Math.sin(t * .7) * 1.3;
                        b.translate(cx, cy);
                        b.rotate(Math.sin(t * .45) * .03 - .25);
                        b.drawImage(S.girlW(t), -s.w * k / 2, -s.h * k / 2, s.w * k, s.h * k);
                        b.restore();
                    }
                    else if (it.k === 'spark') {
                        for (let i = 0; i < 70; i++) {
                            const sx = (i * 37.7) % (it.w * z / cell), sy = (i * 13.3) % 7;
                            const v = Math.max(0, Math.sin(t * (1.2 + (i % 5) * .3) + i * 2.1));
                            if (v < .55)
                                continue;
                            b.globalAlpha = (v - .55) / .45;
                            b.fillStyle = i % 3 ? '#ffffff' : '#9ff4ff';
                            b.fillRect(Math.floor(gx + sx), Math.floor(gy + sy), 1, 1);
                        }
                    }
                }
                b.globalAlpha = 1;
            };
            let t0 = null, live = false, shown = false;
            const paint = ms => {
                if (t0 === null)
                    t0 = ms;
                const t = calm ? 0 : (ms - t0) / 1000;
                const dpr = Math.min(devicePixelRatio || 1, 2), vw = innerWidth, vh = innerHeight;
                if (fx.width !== Math.round(vw * dpr) || fx.height !== Math.round(vh * dpr)) {
                    fx.width = Math.round(vw * dpr);
                    fx.height = Math.round(vh * dpr);
                }
                gl.viewport(0, 0, fx.width, fx.height);
                const r0 = sea.getBoundingClientRect(), cell = L.cell, r = { left: r0.left, top: r0.top + (window.__par || 0) };
                const R0 = Math.floor(-r.top / cell) - 3, rows = Math.ceil(vh / cell) + 7, cols = Math.ceil(vw / cell) + 2;
                compose(t, R0, rows, cols);
                gl.clearColor(0, 0, 0, 0);
                gl.clear(gl.COLOR_BUFFER_BIT);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, buf);
                gl.uniform2f(uRes, fx.width, fx.height);
                gl.uniform2f(uOff, r.left * dpr, (r.top + R0 * cell) * dpr);
                gl.uniform2f(uGrid, cols, rows);
                gl.uniform1f(uCs, cell * dpr);
                gl.uniform1f(uTime, t);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
            };
            const mobileArt = document.createElement('div');
            mobileArt.className = 'mobile-sea-art';
            mobileArt.setAttribute('aria-hidden', 'true');
            sea.insertBefore(mobileArt, sea.querySelector('main'));
            // Mobile tiles stay in document coordinates, so scrolling never depends
            // on a fixed canvas catching up with the viewport.
            const tileH = 384, tiles = new Map();
            const resetMobile = () => {
                tiles.clear();
                mobileArt.replaceChildren();
            };
            const renderMobile = t => {
                const w = Math.ceil(sea.clientWidth), h = Math.ceil(sea.clientHeight), cell = L.cell;
                if (!w || !h)
                    return;
                const r = sea.getBoundingClientRect();
                const vh = document.documentElement.clientHeight || innerHeight;
                const top = Math.max(0, -r.top), bottom = Math.min(h, vh - r.top);
                if (bottom <= top)
                    return;
                const first = Math.floor(top / tileH), last = Math.ceil(bottom / tileH) - 1;
                // Keep only visible tiles and one cached neighbour on either side.
                for (const [i, tile] of tiles) {
                    if (i < first - 1 || i > last + 1) {
                        tile.remove();
                        tiles.delete(i);
                    }
                }
                for (let i = first; i <= last; i++) {
                    const y = i * tileH, th = Math.min(tileH, h - y);
                    // The animation has a small movement envelope around each sprite.
                    const margin = cell * 10;
                    if (!L.items.some(it => it.y <= y + th + margin && it.y + (it.k === 'spark' ? 7 : it.s.h * it.kk) * cell >= y - margin)) {
                        const old = tiles.get(i);
                        if (old) { old.remove(); tiles.delete(i); }
                        continue;
                    }
                    const R0 = Math.floor(y / cell) - 3, rows = Math.ceil(th / cell) + 8, cols = Math.ceil(w / cell) + 2;
                    compose(t, R0, rows, cols);
                    if (fx.width !== w || fx.height !== th) {
                        fx.width = w;
                        fx.height = th;
                    }
                    gl.viewport(0, 0, w, th);
                    gl.clearColor(0, 0, 0, 0);
                    gl.clear(gl.COLOR_BUFFER_BIT);
                    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, buf);
                    gl.uniform2f(uRes, w, th);
                    gl.uniform2f(uOff, 0, R0 * cell - y);
                    gl.uniform2f(uGrid, cols, rows);
                    gl.uniform1f(uCs, cell);
                    gl.uniform1f(uTime, t);
                    gl.drawArrays(gl.TRIANGLES, 0, 3);
                    let tile = tiles.get(i);
                    if (!tile) {
                        tile = mk(w, th);
                        tile.style.top = y + 'px';
                        tile.style.height = th + 'px';
                        tiles.set(i, tile);
                        mobileArt.appendChild(tile);
                    }
                    const ctx = tile.getContext('2d');
                    ctx.clearRect(0, 0, w, th);
                    ctx.drawImage(fx, 0, 0);
                }
            };
            const mobileInterval = 1000 / 30;
            let raf = 0, lastMobile = null, mobileTime = 0, mobileTick = null;
            const stop = () => {
                if (raf) cancelAnimationFrame(raf);
                raf = 0;
                live = false;
                lastMobile = mobileTick = null;
            };
            const frame = ms => {
                raf = 0;
                if (!shown || document.hidden) {
                    stop();
                    return;
                }
                if (L.phone) {
                    if (lastMobile === null || ms - lastMobile >= mobileInterval - .5) {
                        if (mobileTick !== null) mobileTime += Math.min((ms - mobileTick) / 1000, .1);
                        mobileTick = ms;
                        lastMobile = lastMobile === null ? ms : lastMobile + mobileInterval * Math.max(1, Math.floor((ms - lastMobile + .5) / mobileInterval));
                        renderMobile(calm ? 0 : mobileTime);
                    }
                } else {
                    paint(ms);
                }
                if (!calm && shown && !document.hidden)
                    raf = requestAnimationFrame(frame);
                else
                    stop();
            };
            const kick = () => {
                if (!live && L && shown && !document.hidden) {
                    live = true;
                    raf = requestAnimationFrame(frame);
                }
            };
            const refresh = () => {
                stop();
                layout();
                resetMobile();
                kick();
            };
            (async () => {
                const { sprites } = await getLEDImages();
                for (const k of ['j1', 'j2', 'j3', 'f1', 'f2', 'f3', 'bub', 'girl'])
                    S[k] = sprites[k];
                S.spark = { w: 1, h: 1, c: mk(1, 1) };
                S.girlW = makeWarp(S.girl.c);
                shown = true;
                refresh();
                if ('IntersectionObserver' in window) {
                    new IntersectionObserver(([e]) => {
                        shown = e.isIntersecting;
                        if (shown) kick();
                        else {
                            stop();
                            if (!L.phone) {
                                gl.clearColor(0, 0, 0, 0);
                                gl.clear(gl.COLOR_BUFFER_BIT);
                            }
                        }
                    }).observe(sea);
                }
                document.addEventListener('visibilitychange', () => {
                    if (document.hidden) stop();
                    else kick();
                });
                onLayoutResize(refresh);
                document.fonts && document.fonts.ready.then(refresh);
                if (calm)
                    addEventListener('scroll', kick, { passive: true });
            })();
        }
    };
    if ('IntersectionObserver' in window) {
        const artObserver = new IntersectionObserver(([e]) => { if (e.isIntersecting) {
            artObserver.disconnect();
            startSeaArt();
        } }, { rootMargin: '200px' });
        artObserver.observe(sea);
    }
    else
        startSeaArt();
    const split = el => {
        const txt = el.textContent.trim();
        el.setAttribute('aria-label', txt);
        el.textContent = '';
        [...txt].forEach((c, i) => {
            const o = document.createElement('span');
            o.className = 'ch';
            o.style.setProperty('--i', i);
            o.setAttribute('aria-hidden', 'true');
            const n = document.createElement('i');
            n.textContent = c === ' ' ? ' ' : c;
            o.appendChild(n);
            el.appendChild(o);
        });
        el.classList.remove('rvl');
        el.classList.add('spl', 'rvs');
    };
    document.querySelectorAll('.sea h2, .sea h3 > span:nth-child(2), .mlink').forEach(split);
    const stk = document.querySelector('.prof .stk');
    if (stk) {
        const prof = stk.closest('.prof');
        const hint = document.createElement('span');
        hint.className = 'poke';
        hint.textContent = 'さわってみて';
        hint.setAttribute('aria-hidden', 'true');
        prof.appendChild(hint);
        stk.setAttribute('role', 'button');
        stk.tabIndex = 0;
        const cols = ['#ff8ae6', '#5ff0ff', '#ffffff', '#9fb4ff', '#ffd36e'];
        const poke = () => {
            stk.classList.remove('boing');
            void stk.offsetWidth;
            stk.classList.add('boing');
            hint.classList.add('gone');
            const pr = prof.getBoundingClientRect(), r = stk.getBoundingClientRect(), z = parseFloat(sea.style.zoom) || 1;
            const cx = (r.left + r.width / 2 - pr.left) / z, cy = (r.top + r.height / 2 - pr.top) / z;
            for (let i = 0; i < 22; i++) {
                const p = document.createElement('span');
                p.className = 'pt';
                const a = Math.random() * Math.PI * 2, d = 140 + Math.random() * 170, sz = 6 + Math.random() * 9;
                p.style.cssText = `left:${cx}px;top:${cy}px;width:${sz}px;height:${sz}px;background:${cols[i % cols.length]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px;--dl:${Math.random() * .08}s`;
                prof.appendChild(p);
                setTimeout(() => p.remove(), 1300);
            }
        };
        stk.addEventListener('click', poke);
        stk.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            poke();
        } });
    }
    {
        const motto = document.querySelector('.prof p.rv');
        if (motto) {
            const t = motto.textContent.trim(), CMD = 'echo $motto';
            motto.classList.add('motto', 'term');
            motto.innerHTML = `<span class="sr">${t}</span><span class="ln" aria-hidden="true"><span class="pr">shrimp@sea</span><span class="pa">:~$</span> <span class="cmd"></span><span class="cur c1">█</span></span>`
                + `<span class="out" aria-hidden="true"><span class="otx"></span><span class="cur c2">█</span></span>`;
            const cmd = motto.querySelector('.cmd'), otx = motto.querySelector('.otx'), c1 = motto.querySelector('.c1'), c2 = motto.querySelector('.c2');
            const full = () => { cmd.textContent = CMD; otx.textContent = t; c1.remove(); c2.classList.add('show'); };
            if (!document.documentElement.classList.contains('anim') || !('IntersectionObserver' in window))
                full();
            else
                new IntersectionObserver(([e], o) => {
                    if (!e.isIntersecting)
                        return;
                    o.disconnect();
                    const cs = [...CMD];
                    let i = 0;
                    const typeCmd = () => {
                        if (i <= cs.length) {
                            cmd.textContent = cs.slice(0, i++).join('');
                            setTimeout(typeCmd, 80 + Math.random() * 70);
                            return;
                        }
                        setTimeout(() => {
                            c1.remove();
                            c2.classList.add('show');
                            const arr = [...t];
                            let j = 0;
                            const typeOut = () => { if (j <= arr.length) {
                                otx.textContent = arr.slice(0, j++).join('');
                                setTimeout(typeOut, 38);
                            } };
                            typeOut();
                        }, 420);
                    };
                    setTimeout(typeCmd, 600);
                }, { threshold: .6 }).observe(motto);
        }
    }
    {
        const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || /[?&]still/.test(location.search);
        window.__par = 0;
        if (!calm) {
            const sb = document.querySelector('.seabg'), rays = document.querySelector('.rays');
            const led = document.getElementById('led'), copy = document.querySelector('.hero .copy');
            const K = .42;
            window.__parK = K;
            let ticking = false;
            const run = () => {
                ticking = false;
                if (document.documentElement.clientWidth <= 760) {
                    window.__par = 0;
                    return;
                }
                const z = parseFloat(sea.style.zoom) || 1, top = sea.getBoundingClientRect().top;
                const sh = Math.max(0, -top) * K;
                window.__par = sh;
                sb.style.setProperty('--py', (sh / z).toFixed(2) + 'px');
                if (rays)
                    rays.style.translate = `0 ${(sh * .7 / z).toFixed(1)}px`;
                const y = scrollY, vh = innerHeight;
                if (y < vh * 1.3) {
                    led.style.translate = `0 ${(y * .45).toFixed(1)}px`;
                    if (copy)
                        copy.style.translate = `0 ${(y * .22).toFixed(1)}px`;
                }
            };
            addEventListener('scroll', () => { if (document.documentElement.clientWidth > 760 && !ticking) {
                ticking = true;
                requestAnimationFrame(run);
            } }, { passive: true });
            addEventListener('resize', run);
            run();
        }
    }
    const R = document.documentElement;
    if (!R.classList.contains('anim'))
        return;
    if (!('IntersectionObserver' in window)) {
        R.classList.remove('anim');
        return;
    }
    const els = [...document.querySelectorAll('.rv, .rvl, .rvs, .lab')];
    els.forEach(el => {
        const sib = [...el.parentElement.children].filter(c => c.classList.contains('rv'));
        const i = sib.indexOf(el);
        if (i > 0)
            el.style.setProperty('--rd', (i * .09).toFixed(2) + 's');
    });
    const io = new IntersectionObserver(es => es.forEach(e => {
        if (e.isIntersecting) {
            const el = e.target;
            el.classList.add('on');
            io.unobserve(el);
            setTimeout(() => el.style.removeProperty('--rd'), 1600);
        }
    }), { rootMargin: '0px 0px -12% 0px' });
    els.forEach(el => io.observe(el));
})();
