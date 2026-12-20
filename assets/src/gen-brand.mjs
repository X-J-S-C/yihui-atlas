import fs from 'node:fs';
const g = JSON.parse(fs.readFileSync('assets/src/glyphs.json','utf8'));
const PAPER='#fbf3e2', RED='#c2362b';
const seal = (extra='') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="none"${extra}>
  <rect width="256" height="256" rx="34" fill="${RED}"/>
  <path d="M188 26H26v204h204V92" stroke="${PAPER}" stroke-width="7" stroke-linecap="square" stroke-linejoin="miter" opacity=".95"/>
  <path transform="translate(46 190) scale(.164)" d="${g['意'][0]}" fill="${PAPER}"/>
  <circle cx="214" cy="44" r="7" fill="${PAPER}"/>
</svg>
`;
fs.writeFileSync('assets/logo.svg', seal());
fs.writeFileSync('hana-app/assets/icon.svg', seal());
fs.writeFileSync('assets/src/seal.svg', seal());
// cover
const terms=[['景深','shallow depth of field'],['逆光','rim light'],['卡点','beat sync'],['运镜','tracking shot'],['留白','negative space'],['空镜','b-roll'],['微交互','micro-interaction'],['变速','speed ramp'],['共享元素','shared element']];
const cards = terms.map((t,i)=>{const x=860+(i%3)*232, y=190+Math.floor(i/3)*210; return `<g transform="translate(${x} ${y})"><rect width="212" height="132" fill="#faf6ec" stroke="#1b1815" stroke-opacity=".28"/><path fill="none" d="M8 20V8h12M204 112v12h-12" stroke="${RED}" stroke-width="2" ${i%2?'':'opacity="0"'}/><circle cx="${60+i*14}" cy="62" r="${16+(i%3)*8}" fill="${i%4==0?RED:'#1b1815'}" fill-opacity="${i%4==0?.9:.12}"/><text x="0" y="158" font-family="Noto Serif SC,serif" font-weight="900" font-size="22" fill="#1b1815">${t[0]}</text><text x="0" y="178" font-family="Noto Serif SC,serif" font-style="italic" font-size="12.5" fill="#61594d">${t[1]}</text></g>`}).join('');
fs.writeFileSync('assets/src/cover.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900">
<rect width="1600" height="900" fill="#f3eee2"/>
<rect x="40" y="40" width="1520" height="820" fill="none" stroke="#1b1815" stroke-width="1"/>
<rect x="48" y="48" width="1504" height="804" fill="none" stroke="#1b1815" stroke-opacity=".35"/>
<g fill="none" transform="translate(110 100) scale(.5)">${seal().replace(/<svg[^>]*>|<\/svg>/g,'')}</g>
<text x="110" y="420" font-family="Noto Serif SC,serif" font-weight="900" font-size="150" letter-spacing="18" fill="#1b1815">意会</text>
<text x="116" y="472" font-family="Noto Sans SC,sans-serif" font-weight="600" font-size="20" letter-spacing="9" fill="${RED}">YIHUI ATLAS · 写给 AI 的画面词典</text>
<text x="112" y="590" font-family="Noto Serif SC,serif" font-weight="800" font-size="52" fill="#1b1815">只可意会，</text>
<text x="112" y="660" font-family="Noto Serif SC,serif" font-weight="800" font-size="52" fill="#1b1815">现在也能<tspan fill="${RED}">言传</tspan>。</text>
<text x="114" y="760" font-family="Noto Sans SC,sans-serif" font-size="20" fill="#61594d">136 个专业词 · 124 张参考图 · 136 个 60fps 实时演示 · 纯离线</text>
<line x1="790" y1="110" x2="790" y2="790" stroke="#1b1815" stroke-opacity=".25"/>
${cards}
</svg>`);
