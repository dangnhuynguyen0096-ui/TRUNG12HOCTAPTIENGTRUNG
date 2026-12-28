/* Sinh phần 🎤 Luyện diễn nói (văn bản kind '演讲', có t.dn) cho Khẩu ngữ 3, Khẩu ngữ 4 và 3 môn thương mại,
   ghi vào cuối data/<môn>.js (giữa hai dấu @dien-noi).
   Chạy: node hoc/tools/build_speech.js
   Nguồn soạn tay: tools/dien-noi/<môn>.js → module.exports = { prefix, lessons: { n: {
     t: đề diễn thuyết (中文), v: đề tiếng Việt,
     s: bài mẫu: mảng 5 đoạn (nhãn mặc định 开场白 · 提出观点 · 论据一 · 论据二 · 结尾) hoặc mảng [nhãn, đoạn],
     r: [[口语, 书面语, ghi chú]] (văn nói ↔ văn viết, bám nội dung bài),
     p: [nhiệm vụ trình bày nói (中文), tiếng Việt, [các bước]],
     sec: số giây cho bài nói (mặc định 120), link: ghi chú thêm cho đoạn mẫu ở phần nối câu } } }
   Phần tự sinh: từ nối tìm trong bài khóa (theo kho data/dn-kit.js), đoạn mẫu để xem cách nối câu, bài tập
   chọn từ nối, xếp câu thành đoạn, nối văn nói – văn viết, nhận biết bố cục bài diễn thuyết. */
const fs = require('fs'), path = require('path');
const D = path.join(__dirname, '..'), SUBS = ['ky3', 'ky4', 'hntm', 'dtm', 'tmns'];
const KIT = require('../data/dn-kit.js');
const BEGIN = '/* @dien-noi-begin */', END = '/* @dien-noi-end */';
const GB = '/* @ngu-phap-begin */', GE = '/* @ngu-phap-end */';
function cut(src, b, e) { const a = src.indexOf(b); if (a < 0) return src; const z = src.indexOf(e, a); return (src.slice(0, a) + (z < 0 ? '' : src.slice(z + e.length))).replace(/\s+$/, '\n'); }
const DB = {};
global.HOC = { add: s => { DB[s.id] = s; }, gram: () => {} };
const NAME = { ky3: 'Khẩu ngữ 3', ky4: 'Khẩu ngữ 4', hntm: 'HNTM viết', dtm: 'Đọc thương mại', tmns: 'HNTM nghe nói' };
const LB5 = ['开场白', '提出观点', '论据一', '论据二', '结尾'];
const CLASH = { gw: ['zz', 'tj', 'rb', 'sx'], dj: ['zz', 'yg', 'tj', 'rb'], zz: ['dj', 'yg', 'md', 'sx'], rb: ['yg', 'md', 'sx', 'dj'], yg: ['zz', 'rb', 'md', 'jl'], tj: ['zz', 'yg', 'sx', 'zj'],
  sx: ['zz', 'yg', 'tj', 'rb'], sj: ['zz', 'tj', 'rb', 'md'], jl: ['zz', 'yg', 'tj', 'rb'], zj: ['tj', 'rb', 'jl', 'dj'], bj: ['yg', 'zz', 'sx', 'sj'], md: ['zz', 'yg', 'rb', 'sj'], ht: ['yg', 'zz', 'tj', 'rb'] };
const CATS = Object.keys(KIT.G);
const POOL = {}; for (const c of KIT.C) { const w = c[0].split('……')[0].replace(/…/g, ''); if (w.length >= 2) (POOL[c[3]] = POOL[c[3]] || []).push(w); }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuf(a, r) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function clean(p) { return p.replace(/^[\^>|]/, '').replace(/^## .*/, '').replace(/\{\d+\}/g, '……').replace(/\*\*/g, ''); }
function splitS(p) { return (clean(p).match(/[^。！？\n]+[。！？]*[”」』]?/g) || []).map(s => s.trim()).filter(Boolean); }
const SPK = /^[^\s：:，。！？“”]{1,8}[：:]/;
function textsOf(l) { return l.texts.filter(t => t.kind !== '语法' && t.kind !== '演讲' && !t.zh); }
function sentencesOf(l) {
  const out = [];
  for (const t of textsOf(l)) for (const p of t.p) for (let s of splitS(p)) {
    s = s.replace(/^[^\u4e00-\u9fff“「（(A-Za-z0-9]+/, '').replace(SPK, '').replace(/^(\d+[．.、]|（\d+）|\(\d+\))\s*/, '').trim();
    if (/[\u4e00-\u9fff]/.test(s) && !/[a-zàáảãạăâđêôơư]{3,}/i.test(s.replace(/[A-Z]{2,}/g, ''))) out.push([s, t]);
  }
  const seen = new Set(); return out.filter(([s]) => !seen.has(s) && seen.add(s));
}
function reOf(c) { return new RegExp(c[5] || c[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); }
function findConn(l) {
  const ss = sentencesOf(l).filter(([s]) => s.length >= 10 && s.length <= 64);
  const hits = [];
  for (const c of KIT.C) {
    const re = reOf(c), ok = ss.filter(([s]) => re.test(s));
    if (!ok.length) continue;
    ok.sort((a, b) => Math.abs(a[0].length - 32) - Math.abs(b[0].length - 32));
    hits.push({ c, s: ok[0][0], t: ok[0][1], n: ok.length });
  }
  /* bỏ từ đơn nếu câu ví dụ trùng với cặp từ đã có (vd. 但是 khi đã có 虽然……但是) */
  const pairs = hits.filter(x => x.c[0].includes('……'));
  const rest = hits.filter(x => !(!x.c[0].includes('……') && pairs.some(p => p.s === x.s && p.c[0].includes(x.c[0]))));
  /* tối đa 16: mỗi nhóm một từ trước, rồi theo số lần xuất hiện */
  const pick = [], used = new Set();
  for (const cat of CATS) { const x = rest.filter(h => h.c[3] === cat).sort((a, b) => b.n - a.n)[0]; if (x) { pick.push(x); used.add(x); } }
  for (const x of rest.slice().sort((a, b) => b.n - a.n)) if (pick.length < 16 && !used.has(x)) { pick.push(x); used.add(x); }
  pick.sort((a, b) => CATS.indexOf(a.c[3]) - CATS.indexOf(b.c[3]) || KIT.C.indexOf(a.c) - KIT.C.indexOf(b.c));
  return pick;
}
function connCount(s) { return KIT.C.filter(c => reOf(c).test(s)).length + (/(这一?[点种些样]|此|其|该)/.test(s) ? 1 : 0); }
function paras(l) {
  const out = [];
  for (const t of textsOf(l)) t.p.forEach((p, i) => {
    const cp = clean(p);
    if (SPK.test(cp) && cp.length < 90) return;
    const all = splitS(cp.replace(SPK, ''));
    /* đoạn dài: lấy cửa sổ 4–5 câu liền nhau, bắt đầu từ đầu đoạn hoặc câu không mở bằng từ nối */
    const wins = all.length <= 6 ? [all] : [];
    if (all.length > 6) for (let k = 0; k + 4 <= all.length; k++) wins.push(all.slice(k, k + 5));
    for (const ss of wins) {
      if (ss.length < 3 || ss.some(s => s.length < 6 || s.length > 75) || !/[\u4e00-\u9fff]/.test(ss[0]) || SPK.test(ss[0])) continue;
      out.push({ ss, t, sc: ss.reduce((a, s) => a + connCount(s), 0) - (ss.length > 5 ? 1 : 0) });
    }
  });
  return out.sort((a, b) => b.sc - a.sc);
}
let warn = [];
for (const id of SUBS) {
  const srcFile = path.join(__dirname, 'dien-noi', id + '.js');
  if (!fs.existsSync(srcFile)) continue;
  const file = path.join(D, 'data', id + '.js');
  const raw = fs.readFileSync(file, 'utf8');
  eval(cut(cut(raw, BEGIN, END), GB, GE));
  const SRC = require(srcFile), sub = DB[id], out = [];
  for (const l of sub.lessons) {
    const q = SRC.lessons[l.n]; if (!q) { warn.push(id + ' bài ' + l.n + ': chưa soạn'); continue; }
    if (SRC.writtenFirst && q.r && !q._sw) { q.r = q.r.map(x => [x[1], x[0], x[2]]); q._sw = 1; }
    const r = rng(l.n * 7919 + id.charCodeAt(0) * 131 + id.length);
    const parts = q.s.map((x, i) => Array.isArray(x) ? x : [q.s.length === 5 ? LB5[i] : (i === 0 ? '开场白' : i === q.s.length - 1 ? '结尾' : '主体' + '一二三四五'[i - 1]), x]);
    const conn = findConn(l);
    /* bài khóa ít từ nối (thư ngắn): bổ sung từ nối trong bài diễn thuyết mẫu, đánh dấu nguồn “bài mẫu” */
    if (conn.length < 6) {
      const ms = [].concat(...parts.map(p => splitS(p[1])));
      for (const c of KIT.C) {
        if (conn.length >= 8) break;
        if (conn.some(x => x.c === c)) continue;
        const s = ms.find(z => reOf(c).test(z)); if (s) conn.push({ c, s, t: null });
      }
      conn.sort((a, b) => CATS.indexOf(a.c[3]) - CATS.indexOf(b.c[3]) || KIT.C.indexOf(a.c) - KIT.C.indexOf(b.c));
    }
    if (conn.length < 5) warn.push(id + ' bài ' + l.n + ': chỉ tìm thấy ' + conn.length + ' từ nối');
    const ps = paras(l), A = ps[0], B = ps.find(x => x !== A && x.t !== (A && A.t)) || ps.find(x => x !== A && !x.ss.some(s => A.ss.includes(s)));
    const ex = [];
    /* 1. chọn từ nối điền vào câu trong bài */
    const fill = [];
    for (const x of shuf(conn.filter(x => x.t), r)) {
      if (fill.length >= 8) break;
      const w = x.c[0].split('……')[0].replace(/…/g, '');
      if (w.length < 2 || x.s.split(w).length !== 2 || fill.some(f => f[3] === x.s)) continue;
      const pool = shuf([].concat(...CLASH[x.c[3]].map(c => POOL[c] || [])), r).filter(d => !x.s.includes(d) && !w.includes(d) && !d.includes(w));
      const opts = [...new Set(pool)].slice(0, 3); if (opts.length < 3) continue;
      const at = Math.floor(r() * 4); opts.splice(at, 0, w);
      fill.push([x.s.replace(w, '＿＿'), opts, at, x.s]);
    }
    if (fill.length) ex.push({ t: 'mc', q: 'Chọn từ nối đúng cho chỗ trống (câu trong bài khóa)', items: fill.map(f => f.slice(0, 3)) });
    /* 2. xếp câu thành đoạn */
    const ord = [];
    if (B) ord.push(B.ss);
    ord.push(parts.map(p => (p[1].match(/^[^。！？]+[。！？]?/) || [p[1]])[0]));
    ex.push({ t: 'order', q: 'Xếp câu thành đoạn: câu 1 là một đoạn trong bài' + (B ? ' (《' + B.t.title + '》)' : '') + '; câu cuối là câu mở đầu của từng phần trong bài diễn thuyết mẫu', items: ord });
    /* 3. văn nói ↔ văn viết */
    if (q.r && q.r.length >= 2) ex.push({ t: 'match', q: 'Nối câu văn nói (口语) với câu văn viết (书面语) cùng nghĩa', items: q.r.map(x => [x[0], x[1]]) });
    /* 4. bố cục bài diễn thuyết */
    const labs = [...new Set(parts.map(p => p[0]))];
    if (labs.length >= 3) ex.push({ t: 'mc', q: 'Câu sau nằm ở phần nào của bài diễn thuyết mẫu?', items: shuf(parts, r).slice(0, 4).map(p => { const s = (p[1].match(/^[^。！？]+[。！？]?/) || [p[1]])[0]; const o = shuf(labs, r).slice(0, 4); if (!o.includes(p[0])) o[0] = p[0]; const oo = shuf(o, r); return [s, oo, oo.indexOf(p[0])]; }) });
    /* 5. tự luận */
    ex.push({ t: 'open', q: 'Nói / viết theo khung', items: [
      ['Lập dàn ý 3 phần (开场白 – 主体 – 结尾) cho đề “' + q.t + '”, mỗi phần một câu, dùng ít nhất 4 từ nối khác nhóm.', parts.map(p => p[0] + '：' + (p[1].match(/^[^。！？]+[。！？]?/) || [p[1]])[0]).join('\n')],
      ['Trình bày nói: ' + q.p[0], q.p[1]]
    ] });
    const t = {
      id: SRC.prefix + l.n + '-dn', title: '演讲 · ' + q.t, kind: '演讲',
      p: parts.map(p => p[1]),
      notes: conn.map(x => [x.c[0], x.c[1], x.c[2]]),
      ex,
      adv: {
        g: conn.slice(0, 10).map(x => [x.c[0], x.c[2] + ' (' + KIT.G[x.c[3]][1].toLowerCase() + ')', x.s]),
        s: [['Diễn thuyết', 'Đề: ' + q.t + ' — ' + q.v + '. Nói khoảng ' + Math.round((q.sec || 120) / 60) + ' phút theo khung 开场白 – 主体 – 结尾.'], ['Trình bày nói', q.p[0] + ' — ' + q.p[1]]],
        w: [['Bài diễn thuyết', 'Viết bài diễn thuyết khoảng ' + Math.round((q.sec || 120) / 60 * 200) + ' chữ, đề “' + q.t + '” (' + q.v + '). Có lời chào, nêu đề, ba ý có từ đánh số, ví dụ, câu kết kêu gọi hoặc chiếu lại mở bài.'],
          ['Đổi văn viết sang văn nói', 'Chọn một đoạn văn viết trong bài này, viết lại thành lời nói để thuyết trình: tách câu dài, thêm câu dẫn (大家看……), câu hỏi tu từ, từ nối khẩu ngữ (再说、不过、说白了).']]
      },
      dn: { t: q.t, v: q.v, parts, reg: q.r || [], pres: q.p, sec: q.sec || 120,
        conn: conn.map(x => [x.c[0], x.c[1], x.c[2], x.c[3], x.c[4] || '', x.s, x.t ? x.t.id : '', x.t ? (x.t.title.length > 18 ? x.t.title.slice(0, 18) + '…' : x.t.title) : 'bài mẫu']),
        para: A ? A.ss : [], paraSrc: A ? A.t.title : '' }
    };
    if (q.link) t.dn.link = q.link;
    out.push({ n: l.n, i: 999, t });
  }
  const rest = cut(raw, BEGIN, END);
  fs.writeFileSync(file, rest + BEGIN + '\n/* Luyện diễn nói từng bài, sinh từ hoc/tools/dien-noi/' + id + '.js bằng hoc/tools/build_speech.js — sửa ở file nguồn rồi chạy lại. */\nHOC.gram(\'' + id + '\', ' + JSON.stringify(out) + ');\n' + END + '\n');
  console.log(id + ': ' + out.length + ' bài, trung bình ' + (out.reduce((a, o) => a + o.t.dn.conn.length, 0) / (out.length || 1)).toFixed(1) + ' từ nối/bài');
}
if (warn.length) console.log('Lưu ý:\n  ' + warn.join('\n  '));
