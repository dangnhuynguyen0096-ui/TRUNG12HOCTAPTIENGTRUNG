/* Học tiếng Trung theo môn — khung app dùng chung.
   Mỗi môn là 1 file data/<id>.js gọi HOC.add({ id, name, book, lessons:[...] }).
   Mỗi bài (lesson) gồm các văn bản (texts). Mỗi văn bản:
     { id, title, kind, words, src, p:[đoạn văn; "{n}" là chỗ trống n],
       notes:[[từ, pinyin, nghĩa]], ex:[bài tập sách], adv:{ g:[[cấu trúc, giải thích, ví dụ]], an:[[câu, phân tích, dịch]], w:[[tên, đề]] } }
   Bài tập sách (ex[i].t):
     mc     items:[[câu hỏi, [lựa chọn], đáp án (số, hoặc mảng số nếu chọn nhiều)]]
     tf     items:[[nhận định, true | false | 'o' (bài không nhắc tới)]]
     place  o:[câu cần điền], a:[chỉ số lựa chọn cho chỗ trống 1, 2, ...]   (chỗ trống {n} trong đoạn văn)
     cloze  items:[[[A, B, C, D], đáp án]]   (chỗ trống {n} trong đoạn văn, hoặc trong ex.text nếu là đoạn riêng)
     fill   items:[[câu có ___ , đáp án (chuỗi, nhiều đáp án ngăn bằng |)]]
     match  items:[[vế trái, vế phải]]
     order  items:[[vế 1, vế 2, ...]]   (đúng thứ tự, app tự xáo)
     open   items:[[câu hỏi, gợi ý đáp án, (câu cho máy đọc)]]
   Môn nghe (listen: true): p là bài khóa, ẩn đến khi người học bấm hiện; ex.audio là đoạn máy đọc riêng cho một bài tập.
   Mọi phần chấm đều chạy trong máy; phần viết tự do thì có nút sao chép lệnh để nhờ AI chấm. */
(function () {
  'use strict';
  var DB = {}, app = document.getElementById('app'), crumb = document.getElementById('crumb');
  window.HOC = { add: function (s) {
    /* văn mẫu (môn viết): đầu đoạn "^" = căn giữa (标题), ">" = căn phải (落款), "|" = viết sát lề (称呼, 此致…); còn lại lùi đầu dòng hai chữ */
    s.lessons.forEach(function (l) { l.texts.forEach(function (t) {
      if (!t.p.some(function (p) { return /^[\^>|]/.test(p); })) return;
      t.fmt = t.p.map(function (p) { return { '^': 'c', '>': 'r', '|': 'l' }[p.charAt(0)] || ''; });
      t.p = t.p.map(function (p) { return p.replace(/^[\^>|]/, ''); });
    }); });
    DB[s.id] = s;
  }, gram: function (id, list) {
    /* ngữ pháp từng bài (sinh bởi tools/build_grammar.js): chèn văn bản kind '语法' vào bài n ở vị trí i */
    var s = DB[id]; if (!s) return;
    list.forEach(function (g) { var l = s.lessons.filter(function (x) { return x.n === g.n; })[0]; if (l && !l.texts.some(function (t) { return t.id === g.t.id; })) l.texts.splice(Math.min(g.i, l.texts.length), 0, g.t); });
  } };

  /* ---------- tiện ích ---------- */
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === 'on') for (var ev in attrs.on) e.addEventListener(ev, attrs.on[ev]);
      else if (k === 'html') e.innerHTML = attrs[k];
      else if (attrs[k] != null && attrs[k] !== false) e.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c != null && c !== false) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function L(i) { return String.fromCharCode(65 + i); }
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('hoc:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('hoc:' + k, JSON.stringify(v)); } catch (e) {} }
  };
  function plain(s) { return s.replace(/\{\d+\}/g, '……'); }
  function sentences(t) {
    var out = [];
    if (t.zh) return t.zh.map(function (s) { return spoken(s).trim(); });
    t.p.forEach(function (p) {
      (spoken(p).match(/[^。！？；\n]+[。！？；」”]*/g) || []).forEach(function (s) { s = s.trim(); if (s.replace(/[^\u4e00-\u9fff]/g, '').length >= 6) out.push(s); });
    });
    return out;
  }
  function han(s) { return s.replace(/[^\u4e00-\u9fff0-9a-zA-Z]/g, ''); }
  /* độ giống nhau theo chữ (LCS), dùng cho chính tả và luyện nói */
  function lcs(a, b) {
    var m = a.length, n = b.length, prev = new Array(n + 1).fill(0), cur;
    for (var i = 1; i <= m; i++) { cur = [0]; for (var j = 1; j <= n; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]); prev = cur; }
    return prev[n];
  }
  function diffHtml(ref, got) {
    /* tô đỏ chữ trong câu gốc mà người học viết thiếu/sai */
    var a = ref, b = han(got), m = a.length, n = b.length, d = [];
    for (var i = 0; i <= m; i++) { d[i] = []; for (var j = 0; j <= n; j++) d[i][j] = 0; }
    for (i = m - 1; i >= 0; i--) for (j = n - 1; j >= 0; j--) d[i][j] = a[i] === b[j] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
    var out = '', x = 0, y = 0;
    while (x < m) {
      if (y < n && a[x] === b[y]) { out += esc(a[x]); x++; y++; }
      else if (y < n && d[x][y + 1] >= d[x + 1][y]) y++;
      else { out += /[\u4e00-\u9fff]/.test(a[x]) ? '<mark>' + esc(a[x]) + '</mark>' : esc(a[x]); x++; }
    }
    return out;
  }

  /* ---------- đọc to (TTS) và micro ---------- */
  var zhVoice = null;
  /* xếp hạng giọng: ưu tiên giọng thần kinh (Edge: "Online (Natural)" như Xiaoxiao, Yunxi; Chrome: Google 普通话), rồi giọng đại lục */
  function voiceScore(v) {
    var n = v.name || '', s = 0;
    if (/natural|neural/i.test(n)) s += 20; if (/online/i.test(n)) s += 5;
    if (/xiaoxiao|yunxi|xiaoyi|yunjian|hoaimy|namminh/i.test(n)) s += 4;
    if (/google/i.test(n)) s += 10;
    if (/xiaobei|xiaoni|liaoning|shaanxi/i.test(n)) s -= 15; /* giọng phương ngữ */
    if (/zh[-_]CN/i.test(v.lang) || /^vi/i.test(v.lang)) s += 3;
    return s;
  }
  function voicesFor(re) { return window.speechSynthesis ? speechSynthesis.getVoices().filter(function (v) { return re.test(v.lang); }).sort(function (a, b) { return voiceScore(b) - voiceScore(a); }) : []; }
  function pickVoice() {
    var vs = voicesFor(/^zh/i).filter(function (v) { return !/HK|TW|yue/i.test(v.lang); }), want = store.get('voice', '');
    if (!vs.length) vs = voicesFor(/^zh/i);
    zhVoice = vs.filter(function (v) { return v.name === want; })[0] || vs[0] || null;
  }
  if (window.speechSynthesis) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  function speak(text, rate, onend) {
    if (!window.speechSynthesis) { alert('Trình duyệt này không đọc được tiếng Trung. Hãy dùng Chrome hoặc Edge.'); return; }
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text); u.lang = 'zh-CN'; if (zhVoice) u.voice = zhVoice; u.rate = rate || store.get('rate', 0.9);
    if (onend) u.onend = onend;
    speechSynthesis.speak(u);
  }
  /* chỉnh tốc độ đọc: dùng chung cho mọi môn, lưu lại trên máy */
  var RATES = [[0.5, 'Rất chậm'], [0.7, 'Chậm'], [0.9, 'Vừa'], [1, 'Bình thường'], [1.2, 'Nhanh'], [1.5, 'Rất nhanh']];
  function rateCtl() {
    var cur = store.get('rate', 0.9);
    var sel = h('select', { class: 'rate-sel', title: 'Tốc độ giọng đọc' }, RATES.map(function (r) {
      return h('option', { value: r[0] }, ['🔊 ' + r[1] + ' (' + r[0] + '×)']);
    }));
    sel.value = String(cur);
    sel.addEventListener('change', function () {
      store.set('rate', +sel.value);
      document.querySelectorAll('.rate-sel').forEach(function (o) { o.value = sel.value; });
    });
    return h('span', { class: 'voice-ctl' }, [sel, voiceCtl()]);
  }
  /* chọn giọng đọc: liệt kê giọng tiếng Trung có trên máy, giọng tốt nhất lên đầu */
  function voiceCtl() {
    var sel = h('select', { class: 'rate-sel voice-sel', title: 'Giọng đọc' });
    function fill() {
      pickVoice(); sel.innerHTML = '';
      var vs = voicesFor(/^zh/i).filter(function (v) { return !/HK|yue/i.test(v.lang); });
      if (!vs.length) { sel.appendChild(h('option', { value: '' }, ['🗣 Giọng mặc định'])); return; }
      vs.forEach(function (v) { sel.appendChild(h('option', { value: v.name }, ['🗣 ' + v.name.replace(/^Microsoft /, '').replace(/ Online/, '').replace(/ - Chinese.*$/, '').replace(/\s*\(.*?\)\s*$/, function (m) { return /natural/i.test(m) ? ' ✨' : ''; }) + (/natural|neural|google/i.test(v.name) ? '' : ' (thường)')])); });
      if (zhVoice) sel.value = zhVoice.name;
    }
    fill();
    if (window.speechSynthesis && speechSynthesis.addEventListener) speechSynthesis.addEventListener('voiceschanged', fill);
    sel.addEventListener('change', function () {
      store.set('voice', sel.value); pickVoice();
      document.querySelectorAll('.voice-sel').forEach(function (o) { o.value = sel.value; });
      speak('你好，我用这个声音给你读课文。');
    });
    return sel;
  }
  var Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  function listen(cb, onerr) {
    if (!Rec) { onerr('Máy này không nhận giọng nói được. Hãy dùng Chrome trên Android/máy tính.'); return null; }
    var r = new Rec(); r.lang = 'zh-CN'; r.interimResults = false; r.maxAlternatives = 3;
    r.onresult = function (e) { var best = ''; for (var i = 0; i < e.results[0].length; i++) if (e.results[0][i].transcript.length > best.length) best = e.results[0][i].transcript; cb(best); };
    r.onerror = function (e) { onerr(e.error === 'not-allowed' ? 'Bạn cần cho phép dùng micro.' : 'Không nghe rõ, thử lại nhé.'); };
    r.start(); return r;
  }
  function copy(text, btn) {
    var done = function () { var o = btn.textContent; btn.textContent = 'Đã chép ✓'; setTimeout(function () { btn.textContent = o; }, 1600); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, function () { fallback(); }); else fallback();
    function fallback() { var t = h('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) {} t.remove(); }
  }

  /* ---------- 🎧 Nghe nhiều bài liên tục: chọn bài khóa ở nhiều môn, máy đọc nối tiếp từng câu, câu nào có từ khó thì nhắc nghĩa ---------- */
  /* nội dung để nghe của một văn bản: bài khóa (t.p); văn bản ngữ pháp (t.zh) thì đọc câu ví dụ */
  function plParas(t) {
    var ps = t.zh ? t.zh : t.p.map(function (p) { return p.replace(/^## /, ''); });
    return ps.filter(function (p) { return /[一-鿿]/.test(p); });
  }
  function plWords(t) {
    var seen = {}, out = [];
    (t.notes || []).concat((t.adv && t.adv.v) || []).forEach(function (n) { if (n[0] && !seen[n[0]]) { seen[n[0]] = 1; out.push(n); } });
    return out;
  }
  /* mode 'tu' = nghe từ vựng (đọc chữ Hán rồi nghĩa tiếng Việt); không có = nghe bài khóa */
  function playlistView(mode) {
    var W = mode === 'tu', P = W ? 'tw:' : 'pl:', has = W ? function (t) { return plWords(t).length; } : function (t) { return plParas(t).length; };
    function plSel() { return store.get(P + 'sel', []); }
    crumb.textContent = W ? ' › Nghe từ vựng' : ' › Nghe nhiều bài';
    app.innerHTML = '';
    var sel = {}; plSel().forEach(function (k) { sel[k] = 1; });
    var opt = W ? store.get('tw:opt', { rep: 2, gap: 1.5, mix: false, loop: false, vi: true, ex: true, order: 0 })
      : store.get('pl:opt', { rep: 1, gap: 0.6, mix: false, loop: false, show: true, vi: false, duo: true });
    if (!W && opt.duo == null) opt.duo = true;
    function save() { store.set(P + 'sel', Object.keys(sel).filter(function (k) { return sel[k]; })); store.set(P + 'opt', opt); count(); }
    app.appendChild(h('section', { class: 'hero' }, W ? [
      h('h1', null, ['🔤 Nghe từ vựng nhiều bài']),
      h('p', { class: 'muted' }, ['Tích các môn, các bài muốn ôn từ mới. Máy đọc từng từ bằng tiếng Trung rồi đọc nghĩa tiếng Việt, kèm câu trong bài có từ đó, nối tiếp như một danh sách phát. Lựa chọn được nhớ cho lần sau.']),
      h('a', { href: '#/nghe' }, ['🎧 Sang nghe bài khóa ›'])
    ] : [
      h('h1', null, ['🎧 Nghe nhiều bài liên tục']),
      h('p', { class: 'muted' }, ['Tích các môn, các bài khóa muốn nghe. Máy đọc nối tiếp từng câu như một danh sách phát; câu nào có từ khó thì từ đó sáng lên và nghĩa hiện ngay trong ô 💡 (có thể bật đọc to nghĩa tiếng Việt). Lựa chọn được nhớ cho lần sau.']),
      h('a', { href: '#/nghe-tu' }, ['🔤 Sang nghe từ vựng ›'])
    ]));
    var cnt = h('b'), startB = h('button', { class: 'btn', on: { click: start } }, ['▶ Bắt đầu nghe']);
    function count() {
      var n = Object.keys(sel).filter(function (k) { return sel[k]; }).length;
      cnt.textContent = n ? 'Đã chọn ' + n + ' bài' : 'Chưa chọn bài nào';
      startB.disabled = !n;
    }
    SUBJECTS.forEach(function (s) {
      var box = h('details', { class: 'card lesson pl-subj' }), list = h('div', { class: 'texts' }, [h('p', { class: 'muted' }, ['Đang tải…'])]);
      var all = h('input', { type: 'checkbox', title: 'Chọn cả môn (các bài khóa)' }), tag = h('span', { class: 'score' });
      var filled = false, boxes = [];
      function refresh() {
        var on = boxes.filter(function (b) { return b.checked; }).length;
        var main = boxes.filter(function (b) { return !b.dataset.g; }); if (!main.length) main = boxes;
        var full = main.every(function (b) { return b.checked; });
        all.checked = on > 0 && full; all.indeterminate = on > 0 && !full;
        tag.textContent = on ? on + ' bài' : ''; tag.classList.toggle('good', on > 0);
      }
      function fill(cb) {
        if (filled) return cb && cb();
        loadSubject(s.id, function (sub) {
          if (filled || !sub) return; filled = true; list.innerHTML = '';
          sub.lessons.forEach(function (l) {
            l.texts.forEach(function (t) {
              if (!has(t)) return;
              var k = s.id + ':' + t.id, c = h('input', { type: 'checkbox' }); c.checked = !!sel[k]; c.dataset.k = k; if (t.zh) c.dataset.g = 1;
              c.addEventListener('change', function () { sel[k] = c.checked; save(); refresh(); });
              boxes.push(c);
              list.appendChild(h('label', { class: 'trow pl-row' }, [c, h('span', { class: 'tag' }, [(sub.read ? 'Ch.' : 'Bài ') + l.n]), h('span', { class: 'zh tt' }, [t.title]), W ? h('span', { class: 'muted pl-kind' }, [plWords(t).length + ' từ']) : t.kind ? h('span', { class: 'muted pl-kind zh' }, [t.kind]) : null]));
            });
          });
          refresh(); if (cb) cb();
        });
      }
      all.addEventListener('click', function (e) { e.stopPropagation(); });
      all.addEventListener('change', function () {
        var want = all.checked;
        fill(function () {
          /* chọn cả môn = các bài khóa; phần ngữ pháp (chỉ có câu ví dụ) chỉ tự chọn khi môn không có bài khóa nào */
          var main = boxes.filter(function (b) { return !b.dataset.g; }); if (!main.length) main = boxes;
          (want ? main : boxes).forEach(function (b) { b.checked = want; sel[b.dataset.k] = want; });
          save(); refresh();
        });
      });
      box.addEventListener('toggle', function () { if (box.open) fill(); });
      box.appendChild(h('summary', null, [all, ' ', h('b', null, [s.name]), ' ', h('span', { class: 'zh muted' }, [s.book]), ' ', tag]));
      box.appendChild(list); app.appendChild(box);
      if (plSel().some(function (k) { return k.indexOf(s.id + ':') === 0; })) fill();
    });
    function ck(key, label) { var c = h('input', { type: 'checkbox' }); c.checked = !!opt[key]; c.addEventListener('change', function () { opt[key] = c.checked; save(); }); return h('label', { class: 'pl-opt' }, [c, ' ' + label]); }
    function pick(key, label, vals) {
      var s = h('select', null, vals.map(function (v) { return h('option', { value: v[0] }, [v[1]]); })); s.value = String(opt[key]);
      s.addEventListener('change', function () { opt[key] = +s.value; save(); }); return h('label', { class: 'pl-opt' }, [label + ' ', s]);
    }
    if (W) app.appendChild(h('section', { class: 'card' }, [h('h3', null, ['Cách nghe']),
      h('div', { class: 'bar' }, [rateCtl(), pick('rep', 'Đọc chữ Hán', [[1, '1 lần'], [2, '2 lần'], [3, '3 lần']]), pick('gap', 'Nghỉ sau mỗi từ', [[0.5, '0,5 giây'], [1.5, '1,5 giây'], [3, '3 giây (kịp đọc theo)'], [5, '5 giây']]),
        pick('order', 'Thứ tự', [[0, 'Tiếng Trung → nghĩa'], [1, 'Nghĩa → tiếng Trung (tự nhớ lại)']])]),
      h('div', { class: 'bar' }, [ck('vi', 'Đọc to nghĩa tiếng Việt'), ck('ex', 'Đọc câu trong bài có từ đó'), ck('mix', 'Trộn thứ tự các từ'), ck('due', 'Bỏ qua từ đã đánh dấu ⭐ thuộc'), ck('loop', 'Hết danh sách thì nghe lại từ đầu')])
    ]));
    else app.appendChild(h('section', { class: 'card' }, [h('h3', null, ['Cách nghe']),
      h('div', { class: 'bar' }, [rateCtl(), pick('rep', 'Mỗi bài nghe', [[1, '1 lần'], [2, '2 lần'], [3, '3 lần']]), pick('gap', 'Nghỉ giữa các câu', [[0, 'không nghỉ'], [0.6, '0,6 giây'], [1.5, '1,5 giây'], [3, '3 giây (kịp nhẩm lại)']])]),
      h('div', { class: 'bar' }, [ck('mix', 'Trộn thứ tự các bài'), ck('loop', 'Hết danh sách thì nghe lại từ đầu'), ck('show', 'Hiện chữ khi nghe'), ck('vi', 'Đọc to nghĩa tiếng Việt của từ khó (lần đầu gặp trong bài)'), ck('duo', 'Hội thoại: mỗi người nói một giọng (nam/nữ)')])
    ]));
    app.appendChild(h('div', { class: 'bar sticky' }, [startB, cnt, h('button', { class: 'btn ghost sm', on: { click: function () {
      Object.keys(sel).forEach(function (k) { sel[k] = false; }); app.querySelectorAll('.pl-subj input').forEach(function (c) { c.checked = false; c.indeterminate = false; }); app.querySelectorAll('.pl-subj .score').forEach(function (x) { x.textContent = ''; }); save();
    } } }, ['Bỏ chọn hết'])]));
    count();
    function start() {
      var keys = Object.keys(sel).filter(function (k) { return sel[k]; }), ids = [];
      keys.forEach(function (k) { var id = k.split(':')[0]; if (ids.indexOf(id) < 0) ids.push(id); });
      startB.disabled = true; startB.textContent = 'Đang chuẩn bị…';
      (function next(i) {
        if (i < ids.length) return loadSubject(ids[i], function () { next(i + 1); });
        var q = [];
        /* giữ thứ tự môn như danh sách môn, bài như trong sách */
        SUBJECTS.forEach(function (s) { var sub = DB[s.id]; if (!sub) return; sub.lessons.forEach(function (l) { l.texts.forEach(function (t) { if (sel[s.id + ':' + t.id] && has(t)) q.push({ sub: sub, l: l, t: t }); }); }); });
        if (W) return wordPlayer(q, opt);
        if (opt.mix) q = shuffle(q);
        var full = []; q.forEach(function (x) { for (var r = 0; r < (opt.rep || 1); r++) full.push({ sub: x.sub, l: x.l, t: x.t, r: r }); });
        player(full, opt);
      })(0);
    }
  }

  var viVoice = null, wakeLock = null;
  /* đọc một câu rồi gọi cb, nhưng chỉ khi live() còn đúng (người học bấm sang chỗ khác thì lượt cũ bỏ) */
  function utter(text, lang, voice, live, cb) {
    var done = false, began = Date.now(), u = new SpeechSynthesisUtterance(text);
    u.lang = lang; u.rate = store.get('rate', 0.9);
    if (lang === 'zh-CN' && zhVoice) u.voice = voice || zhVoice; if (lang === 'vi-VN' && viVoice) u.voice = viVoice;
    function fin() { if (done) return; done = true; clearInterval(w); if (live()) cb(); }
    u.onend = fin; u.onerror = fin;
    /* phòng khi máy không báo đọc xong (hay gặp trên điện thoại) */
    var w = setInterval(function () { var el = Date.now() - began; if ((el > 1500 && !speechSynthesis.speaking && !speechSynthesis.pending) || el > 4000 + text.length * 600 / u.rate) fin(); }, 400);
    speechSynthesis.speak(u);
  }
  /* giữ màn hình sáng khi đang nghe (tắt màn hình thì trình duyệt ngừng đọc) */
  function keepAwake(on) {
    try {
      if (on && !wakeLock && navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { wakeLock = l; }, function () {});
      if (!on && wakeLock) { wakeLock.release(); wakeLock = null; }
    } catch (e) {}
  }
  function pickVi() { viVoice = voicesFor(/^vi/i)[0] || null; }
  function player(queue, opt) {
    app.innerHTML = '';
    if (!window.speechSynthesis) { app.appendChild(h('p', { class: 'card' }, ['Trình duyệt này không đọc được tiếng Trung. Hãy dùng Chrome hoặc Edge.'])); return; }
    pickVi(); pickVoice();
    var tok = 0, qi = 0, si = 0, segs = [], playing = false, said = {}, timer = null;
    var head = h('div', { class: 'pl-head' }), hint = h('div', { class: 'pl-hint card' }), art = h('article', { class: 'zh reading pl-art' }), upnext = h('ol', { class: 'pl-queue' });
    var pp = h('button', { class: 'btn', on: { click: function () { playing ? pause() : go(qi, si); } } }, ['⏸ Tạm dừng']);
    var ctl = h('div', { class: 'bar sticky pl-ctl' }, [
      h('button', { class: 'btn ghost', title: 'Câu trước', on: { click: function () { go(qi, Math.max(0, si - 1)); } } }, ['⏮']), pp,
      h('button', { class: 'btn ghost', title: 'Câu sau', on: { click: function () { si + 1 < segs.length ? go(qi, si + 1) : go(qi + 1, 0); } } }, ['⏭']),
      h('button', { class: 'btn ghost', on: { click: function () { go(qi - 1 >= 0 ? qi - 1 : 0, 0); } } }, ['‹ Bài trước']),
      h('button', { class: 'btn ghost', on: { click: function () { go(qi + 1, 0); } } }, ['Bài sau ›']),
      rateCtl(),
      h('button', { class: 'btn ghost', on: { click: function () { stop(); playlistView(); } } }, ['⏹ Chọn lại bài'])
    ]);
    var showB = h('button', { class: 'btn ghost sm', on: { click: function () { opt.show = !opt.show; store.set('pl:opt', opt); draw(); } } });
    app.appendChild(head); app.appendChild(hint); app.appendChild(h('div', { class: 'bar' }, [showB])); app.appendChild(art);
    app.appendChild(h('details', { class: 'card' }, [h('summary', null, ['Danh sách phát (' + queue.length + ')']), upnext]));
    app.appendChild(ctl);
    queue.forEach(function (x, i) { upnext.appendChild(h('li', null, [h('a', { href: 'javascript:void 0', on: { click: function () { go(i, 0); } } }, [x.sub.name + ' · ' + (x.sub.read ? 'Ch.' : 'Bài ') + x.l.n + ' · ', h('span', { class: 'zh' }, [x.t.title]), x.r ? ' (lần ' + (x.r + 1) + ')' : ''])])); });
    bindGloss(art);
    art.addEventListener('click', function (e) { if (e.target.closest('.nw')) return; var s = e.target.closest('.pl-s'); if (s && s.dataset.i) go(qi, +s.dataset.i); });
    window.addEventListener('hashchange', stop, { once: true });

    function build() {
      var x = queue[qi], t = x.t, words = plWords(t);
      segs = []; art.innerHTML = ''; said = x.r ? said : {};
      plParas(t).forEach(function (p) {
        var para = h('p'), who = null;
        (plain(p).match(/[^。！？；\n]+[。！？；」”]*|\n/g) || []).forEach(function (s) {
          if (s === '\n') { who = null; return para.appendChild(h('br')); }
          /* hội thoại: "男：", "张天舒：" đầu câu = người nói; mỗi người một giọng */
          var lab = s.match(/^\s*([^\s：:，。！？“”［\[]{1,5})[：:]/);
          if (lab) who = lab[1];
          var say = spoken(s).replace(/［[^］]*］/g, '').trim(), ok = /[一-鿿]/.test(say);
          var hw = ok ? words.filter(function (n) { return s.indexOf(n[0]) >= 0; }) : [];
          var sp = h('span', { class: 'pl-s', html: paraHtml(s, words) }); if (ok) { sp.dataset.i = segs.length; segs.push({ say: say, hw: hw, el: sp, who: who }); }
          para.appendChild(sp);
        });
        art.appendChild(para);
      });
      head.innerHTML = '';
      head.appendChild(h('p', { class: 'muted' }, ['Bài ' + (qi + 1) + '/' + queue.length + ' · ' + x.sub.name + ' · ' + (x.sub.read ? 'Chương ' : 'Bài ') + x.l.n + (x.r ? ' · nghe lần ' + (x.r + 1) : '')]));
      head.appendChild(h('h1', { class: 'zh' }, [t.title]));
      upnext.querySelectorAll('li').forEach(function (li, i) { li.classList.toggle('on', i === qi); });
      draw();
    }
    /* giọng cho người nói: 男/先生… giọng nam, 女/小姐… giọng nữ, còn lại xen kẽ nữ/nam theo thứ tự xuất hiện; lời dẫn dùng giọng đã chọn */
    var MALE = /yunxi|yunjian|yunyang|yunxia|yunfeng|yunhao|yunye|yunze|kangkang|male|男/i;
    function voiceOf(who) {
      if (!who || opt.duo === false) return null;
      var vs = voicesFor(/^zh/i).filter(function (v) { return !/HK|TW|yue/i.test(v.lang) && !/xiaobei|xiaoni|liaoning|shaanxi/i.test(v.name); });
      var good = vs.filter(function (v) { return /natural|neural/i.test(v.name); }); if (good.length >= 2) vs = good;
      var m = vs.filter(function (v) { return MALE.test(v.name); }), f = vs.filter(function (v) { return !MALE.test(v.name); });
      if (!m.length || !f.length) return null;
      var ks = []; segs.forEach(function (s) { if (s.who && ks.indexOf(s.who) < 0) ks.push(s.who); });
      var i = ks.indexOf(who), male = /男|先生|爸|父|哥|弟|爷|叔|伯|^[BＢ乙]$/.test(who) ? true : /女|小姐|太太|妈|母|姐|妹|奶|阿姨|^[AＡ甲]$/.test(who) ? false : i % 2 === 1;
      var pool = male ? m : f;
      return pool[Math.floor(i / 2) % pool.length];
    }
    function draw() { art.hidden = !opt.show; showB.textContent = opt.show ? '🙈 Ẩn chữ (chỉ nghe)' : '👁 Hiện chữ'; }
    function hintFor(seg) {
      hint.innerHTML = '';
      hint.appendChild(h('h3', null, ['💡 Từ khó trong câu đang đọc']));
      if (!seg || !seg.hw.length) { hint.appendChild(h('p', { class: 'muted' }, ['(câu này không có từ khó)'])); return; }
      var dl = h('dl', { class: 'notes' });
      seg.hw.forEach(function (n) { dl.appendChild(h('dt', { class: 'zh' }, [n[0]])); dl.appendChild(h('dd', null, [h('span', { class: 'pl-py' }, [n[1]]), ' · ' + n[2]])); });
      hint.appendChild(dl);
    }
    /* đọc một câu; chỉ gọi tiếp khi vẫn đúng lượt (bấm nút khác thì lượt cũ bỏ) */
    function say(text, lang, cb, voice) { var my = tok; utter(text, lang, voice, function () { return my === tok; }, cb); }
    function later(ms, fn) { var my = tok; clearTimeout(timer); timer = setTimeout(function () { if (my === tok) fn(); }, ms); }
    function go(q, s) {
      tok++; speechSynthesis.cancel(); clearTimeout(timer);
      if (q >= queue.length) { if (opt.loop && queue.length) q = 0; else return finish(); }
      if (q < 0) q = 0;
      var fresh = q !== qi || !segs.length; qi = q; si = s;
      if (fresh) build();
      playing = true; pp.textContent = '⏸ Tạm dừng'; wake(true);
      var x = queue[qi];
      if (s === 0 && fresh && /[一-鿿]/.test(x.t.title)) say(x.t.title.replace(/[（(].*?[)）]/g, ''), 'zh-CN', function () { later(800, step); });
      else step();
    }
    function step() {
      if (si >= segs.length) { return later(1800, function () { go(qi + 1, 0); }); }
      var seg = segs[si];
      art.querySelectorAll('.pl-s.on, .nw.hot').forEach(function (e) { e.classList.remove('on', 'hot'); });
      seg.el.classList.add('on'); seg.el.querySelectorAll('.nw').forEach(function (e) { e.classList.add('hot'); });
      if (opt.show) seg.el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      hintFor(seg);
      say(seg.say, 'zh-CN', function () {
        var news = opt.vi && viVoice ? seg.hw.filter(function (n) { return !said[n[0]]; }) : [];
        (function vi(k) {
          if (k < news.length) { said[news[k][0]] = 1; return say(news[k][0], 'zh-CN', function () { say(news[k][2], 'vi-VN', function () { vi(k + 1); }); }); }
          si++; later((opt.gap || 0) * 1000 + 150, step);
        })(0);
      }, voiceOf(seg.who));
    }
    function pause() { tok++; speechSynthesis.cancel(); clearTimeout(timer); playing = false; pp.textContent = '▶ Nghe tiếp'; wake(false); }
    function stop() { pause(); }
    function finish() {
      playing = false; pp.textContent = '▶ Nghe tiếp'; wake(false);
      hint.innerHTML = ''; hint.appendChild(h('p', null, ['✅ Đã nghe hết danh sách ' + queue.length + ' bài.']));
      hint.appendChild(h('div', { class: 'bar' }, [h('button', { class: 'btn', on: { click: function () { segs = []; go(0, 0); } } }, ['↻ Nghe lại từ đầu']), h('button', { class: 'btn ghost', on: { click: playlistView } }, ['Chọn bài khác'])]));
    }
    /* giữ màn hình sáng khi đang nghe (tắt màn hình thì trình duyệt ngừng đọc) */
    var wake = keepAwake;
    if (opt.vi && !viVoice) hint.appendChild(h('p', { class: 'muted' }, ['Máy này chưa có giọng đọc tiếng Việt nên nghĩa chỉ hiện chữ, không đọc to.']));
    qi = -1; go(0, 0);
  }

  /* nghe từ vựng: mỗi từ đọc chữ Hán (1–3 lần), nghĩa tiếng Việt, rồi câu trong bài có từ đó */
  function wordPlayer(texts, opt) {
    app.innerHTML = '';
    if (!window.speechSynthesis) { app.appendChild(h('p', { class: 'card' }, ['Trình duyệt này không đọc được tiếng Trung. Hãy dùng Chrome hoặc Edge.'])); return; }
    pickVi(); pickVoice();
    var items = [], seen = {}, d = today();
    texts.forEach(function (x) {
      var ss = sentences(x.t), srs = srsGet(x.sub.id);
      plWords(x.t).forEach(function (n) {
        var k = x.sub.id + ':' + n[0]; if (seen[k]) return; seen[k] = 1;
        if (opt.due && srs[n[0]] && srs[n[0]].d > d) return; /* bỏ từ đã thuộc (chưa tới hạn ôn) */
        items.push({ w: n[0], py: n[1], vi: n[2], sub: x.sub, l: x.l, t: x.t, ex: ss.filter(function (s) { return s.indexOf(n[0]) >= 0; })[0] || '' });
      });
    });
    if (opt.mix) items = shuffle(items);
    var tok = 0, i = 0, playing = false, timer = null;
    var head = h('p', { class: 'muted' }), card = h('div', { class: 'card tw-card' }), list = h('ul', { class: 'tw-list' });
    var pp = h('button', { class: 'btn', on: { click: function () { playing ? pause() : go(i); } } }, ['⏸ Tạm dừng']);
    app.appendChild(head); app.appendChild(card);
    app.appendChild(h('details', { class: 'card', open: true }, [h('summary', null, ['Danh sách từ (' + items.length + ')']), list]));
    app.appendChild(h('div', { class: 'bar sticky pl-ctl' }, [
      h('button', { class: 'btn ghost', title: 'Từ trước', on: { click: function () { go(Math.max(0, i - 1)); } } }, ['⏮']), pp,
      h('button', { class: 'btn ghost', title: 'Từ sau', on: { click: function () { go(i + 1); } } }, ['⏭']),
      h('button', { class: 'btn ghost', title: 'Đánh dấu đã thuộc và bỏ khỏi lượt nghe này', on: { click: known } }, ['⭐ Thuộc rồi']),
      rateCtl(),
      h('button', { class: 'btn ghost', on: { click: function () { pause(); playlistView('tu'); } } }, ['⏹ Chọn lại bài'])
    ]));
    var lastT = null;
    items.forEach(function (x, k) {
      if (x.t !== lastT) { lastT = x.t; list.appendChild(h('li', { class: 'tw-grp' }, [x.sub.name + ' · ' + (x.sub.read ? 'Ch.' : 'Bài ') + x.l.n + ' · ', h('span', { class: 'zh' }, [x.t.title])])); }
      x.li = h('li', { class: 'tw-row', on: { click: function () { go(items.indexOf(x)); } } }, [h('b', { class: 'zh' }, [x.w]), ' ', h('span', { class: 'pl-py' }, [x.py]), ' · ' + x.vi]);
      list.appendChild(x.li);
    });
    window.addEventListener('hashchange', pause, { once: true });
    function say(text, lang, cb) { var my = tok; utter(text, lang, null, function () { return my === tok; }, cb); }
    function later(ms, fn) { var my = tok; clearTimeout(timer); timer = setTimeout(function () { if (my === tok) fn(); }, ms); }
    function show(x, reveal) {
      card.innerHTML = '';
      var zh = h('p', { class: 'zh tw-w' }, [x.w]), py = h('p', { class: 'pl-py tw-py' }, [x.py]), vi = h('p', { class: 'tw-vi' }, [x.vi]);
      if (!reveal) { zh.classList.add('tw-hide'); py.classList.add('tw-hide'); }
      card.appendChild(zh); card.appendChild(py); card.appendChild(vi);
      if (x.ex) card.appendChild(h('p', { class: 'zh tw-ex', html: esc(x.ex).split(esc(x.w)).join('<b>' + esc(x.w) + '</b>') }));
      card.appendChild(h('p', { class: 'muted tw-src' }, [x.sub.name + ' · ' + (x.sub.read ? 'Chương ' : 'Bài ') + x.l.n + ' · ' + x.t.title]));
      head.textContent = 'Từ ' + (i + 1) + '/' + items.length;
      items.forEach(function (y) { y.li.classList.toggle('on', y === x); });
      if (x.li.scrollIntoView) x.li.scrollIntoView({ block: 'nearest' });
    }
    function go(k) {
      tok++; speechSynthesis.cancel(); clearTimeout(timer);
      if (k >= items.length) { if (opt.loop && items.length) k = 0; else return finish(); }
      i = Math.max(0, k); playing = true; pp.textContent = '⏸ Tạm dừng'; keepAwake(true);
      var x = items[i], n = 0, viOn = opt.vi !== false && viVoice;
      function zh(cb) { show(x, true); (function rep() { say(x.w, 'zh-CN', function () { if (++n < (opt.rep || 1)) later(700, rep); else later(500, cb); }); })(); }
      /* chưa có giọng tiếng Việt thì dừng một chút cho kịp đọc nghĩa */
      function vi(cb) { if (viOn) say(x.vi, 'vi-VN', function () { later(400, cb); }); else later(1200 + x.vi.length * 50, cb); }
      function ex(cb) { if (opt.ex && x.ex) say(x.ex, 'zh-CN', cb); else cb(); }
      function next() { later((opt.gap || 0) * 1000 + 200, function () { go(i + 1); }); }
      if (+opt.order === 1) { show(x, false); vi(function () { later(1500, function () { zh(function () { ex(next); }); }); }); }
      else zh(function () { vi(function () { ex(next); }); });
    }
    function pause() { tok++; speechSynthesis.cancel(); clearTimeout(timer); playing = false; pp.textContent = '▶ Nghe tiếp'; keepAwake(false); }
    function known() {
      var x = items[i]; if (!x) return;
      srsGrade(x.sub.id, x.w, true); x.li.classList.add('tw-known');
      items.splice(i, 1); if (!items.length) return finish();
      go(i);
    }
    function finish() {
      pause(); card.innerHTML = '';
      card.appendChild(h('p', null, ['✅ Đã nghe hết ' + items.length + ' từ.']));
      card.appendChild(h('div', { class: 'bar' }, [h('button', { class: 'btn', on: { click: function () { go(0); } } }, ['↻ Nghe lại từ đầu']), h('button', { class: 'btn ghost', on: { click: function () { playlistView('tu'); } } }, ['Chọn bài khác'])]));
    }
    if (!items.length) return finish();
    if (opt.vi !== false && !viVoice) app.insertBefore(h('p', { class: 'tip' }, ['Máy này chưa có giọng đọc tiếng Việt nên nghĩa chỉ hiện chữ (máy dừng một chút cho bạn đọc). Mở bằng Microsoft Edge sẽ có giọng tiếng Việt HoaiMy.']), card);
    go(0);
  }

  /* ---------- lặp lại ngắt quãng cho từ vựng ---------- */
  var GAP = [0, 1, 3, 7, 16, 35, 80];
  function today() { return Math.floor(Date.now() / 864e5); }
  function srsGet(sid) { return store.get('srs:' + sid, {}); }
  function srsGrade(sid, w, ok) {
    var s = srsGet(sid), c = s[w] || { b: 0, d: 0 };
    c.b = ok ? Math.min(c.b + 1, GAP.length - 1) : 0; c.d = today() + (ok ? GAP[c.b] : 0);
    s[w] = c; store.set('srs:' + sid, s);
  }
  function allWords(sub, filter) {
    var seen = {}, out = [];
    sub.lessons.forEach(function (l) { l.texts.forEach(function (t) {
      if (filter && !filter(l, t)) return;
      (t.notes || []).forEach(function (n) { if (!seen[n[0]]) { seen[n[0]] = 1; out.push({ w: n[0], py: n[1], vi: n[2], t: t }); } });
    }); });
    return out;
  }
  function dueWords(sub, list) { var s = srsGet(sub.id), d = today(); return (list || allWords(sub)).filter(function (x) { var c = s[x.w]; return !c || c.d <= d; }); }

  /* ---------- tải môn ---------- */
  function loadSubject(id, cb) {
    if (DB[id]) return cb(DB[id]);
    var sc = h('script', { src: 'data/' + id + '.js' });
    sc.onload = function () { cb(DB[id]); };
    sc.onerror = function () { app.innerHTML = '<p class="card">Chưa tải được môn này.</p>'; };
    document.body.appendChild(sc);
  }
  function findText(sub, tid) { var r = null; sub.lessons.forEach(function (l) { l.texts.forEach(function (t) { if (t.id === tid) r = { l: l, t: t }; }); }); return r; }
  function bestOf(sid, tid) { return store.get('best:' + sid + ':' + tid, null); }

  /* ---------- ⏰ Nhắc học bài (#/nhac) ----------
     1) Thêm lịch nhắc lặp lại vào lịch điện thoại (.ics cho iPhone / lịch máy, link Google Calendar cho Android): báo cả khi app đóng.
     2) Thông báo của app: khi app đang mở (hoặc chạy nền), đến giờ mà hôm nay chưa học thì hiện thông báo; Chrome Android đã cài app còn thử nhắc nền (periodic sync, máy tự quyết giờ chạy).
     3) Ghi ngày đã học (mở một bài / ôn từ / nghe) để đếm chuỗi ngày và nhắc ở trang chủ. */
  var APP_URL = location.protocol === 'file:' ? 'https://dangnhuynguyen0096-ui.github.io/TRUNG12HOCTAPTIENGTRUNG/hoc/' : location.href.split('#')[0].replace(/index\.html$/, '');
  var DAYS = [['MO', 'T2'], ['TU', 'T3'], ['WE', 'T4'], ['TH', 'T5'], ['FR', 'T6'], ['SA', 'T7'], ['SU', 'CN']];
  function nhacCfg() {
    var c = store.get('nhac', { times: ['20:00'], days: ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'], msg: 'Đến giờ học tiếng Trung rồi! Mở app học một bài nhé 📚', notify: false, skip: false, v: 2 });
    /* bản cũ mặc định “không báo nếu hôm nay đã học” làm chuông im khi vừa mở bài; nay mặc định luôn báo */
    if (c.v !== 2) { c.skip = false; c.v = 2; store.set('nhac', c); }
    return c;
  }
  function pad2(n) { return ('0' + n).slice(-2); }
  function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function dayCode(d) { return DAYS[(d.getDay() + 6) % 7][0]; }
  function markStudy(href, label) {
    var ds = store.get('hoc:days', []), k = dayKey();
    if (ds[ds.length - 1] !== k) { ds.push(k); store.set('hoc:days', ds.slice(-400)); }
    if (href) store.set('hoc:last', { href: href, label: label, at: Date.now() });
  }
  function studiedToday() { var ds = store.get('hoc:days', []); return ds[ds.length - 1] === dayKey(); }
  function streak() {
    var ds = store.get('hoc:days', []), set = {}, n = 0, d = new Date();
    ds.forEach(function (x) { set[x] = 1; });
    if (!set[dayKey(d)]) d.setDate(d.getDate() - 1);
    while (set[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function nextStart(t, days) {
    var p = t.split(':'), d = new Date(); d.setHours(+p[0], +p[1], 0, 0);
    if (d < new Date()) d.setDate(d.getDate() + 1);
    for (var i = 0; i < 7 && days && days.indexOf(dayCode(d)) < 0; i++) d.setDate(d.getDate() + 1);
    return d;
  }
  function icsStamp(d) { return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + 'T' + pad2(d.getHours()) + pad2(d.getMinutes()) + '00'; }
  function icsEsc(s) { return String(s).replace(/[\;,]/g, function (c) { return '\\' + c; }).replace(/\n/g, '\\n'); }
  function makeIcs(c) {
    var now = new Date(), utc = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, ''), L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Hoc theo mon//Nhac hoc bai//VI', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    c.times.forEach(function (t) {
      var s = nextStart(t, c.days), e = new Date(s.getTime() + 30 * 60000);
      L.push('BEGIN:VEVENT', 'UID:nhac-hoc-' + t.replace(':', '') + '-' + utc + '@hoc-theo-mon', 'DTSTAMP:' + utc, 'DTSTART:' + icsStamp(s), 'DTEND:' + icsStamp(e),
        'RRULE:FREQ=WEEKLY;BYDAY=' + c.days.join(','), 'SUMMARY:' + icsEsc('📚 Học tiếng Trung'), 'DESCRIPTION:' + icsEsc(c.msg + '\nMở app: ' + APP_URL), 'URL:' + APP_URL,
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(c.msg), 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
    });
    L.push('END:VCALENDAR');
    return L.join('\r\n') + '\r\n';
  }
  function gcalLink(c, t) {
    var s = nextStart(t, c.days), e = new Date(s.getTime() + 30 * 60000), tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (x) {}
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent('📚 Học tiếng Trung') + '&dates=' + icsStamp(s) + '/' + icsStamp(e) +
      (tz ? '&ctz=' + encodeURIComponent(tz) : '') + '&recur=' + encodeURIComponent('RRULE:FREQ=WEEKLY;BYDAY=' + c.days.join(',')) + '&details=' + encodeURIComponent(c.msg + '\nMở app: ' + APP_URL);
  }
  /* cấu hình cho service worker (không đọc được localStorage) → để trong Cache Storage */
  function nhacSync(c) {
    if (!window.caches) return;
    caches.open('hoc-nhac').then(function (ca) { return ca.put('./nhac-cfg.json', new Response(JSON.stringify({ c: c, studied: studiedToday() ? dayKey() : '', url: APP_URL }), { headers: { 'Content-Type': 'application/json' } })); }).catch(function () {});
    if (c.notify && navigator.serviceWorker) navigator.serviceWorker.ready.then(function (reg) {
      if (reg.periodicSync) return navigator.permissions.query({ name: 'periodic-background-sync' }).then(function (p) { if (p.state === 'granted') return reg.periodicSync.register('nhac-hoc', { minInterval: 60 * 60 * 1000 }); });
    }).catch(function () {});
  }
  function notifyNow(body) {
    var opt = { body: body, icon: 'icon.svg', badge: 'icon.svg', tag: 'nhac-hoc', renotify: true, requireInteraction: true, vibrate: [400, 200, 400, 200, 400], data: { url: APP_URL } };
    if (navigator.serviceWorker && location.protocol !== 'file:') navigator.serviceWorker.ready.then(function (r) { r.showNotification('📚 Học theo môn', opt); }).catch(function () { try { new Notification('📚 Học theo môn', opt); } catch (e) {} });
    else try { new Notification('📚 Học theo môn', opt); } catch (e) {}
  }
  function nhacTick() {
    var c = nhacCfg(), now = new Date();
    if (window.Notification && Notification.permission !== 'granted') c.notify = false;
    if (!c.notify && (c.sound || 'dingdong') === 'tat') return;
    if (c.days.indexOf(dayCode(now)) < 0 || (c.skip && studiedToday())) return;
    var sn = store.get('nhac:snooze', 0);
    if (sn && now >= sn) { store.set('nhac:snooze', 0); if (c.notify) notifyNow(c.msg); ringAlarm(); return; }
    c.times.forEach(function (t) {
      var p = t.split(':'), at = new Date(now); at.setHours(+p[0], +p[1], 0, 0);
      var key = 'nhac:fired:' + dayKey() + ':' + t, diff = now - at;
      if (diff >= 0 && diff < 60 * 60000 && !store.get(key, false)) { store.set(key, true); if (c.notify) notifyNow(c.msg); if ((c.sound || 'dingdong') !== 'tat' && document.visibilityState === 'visible') ringAlarm(); }
    });
  }
  setInterval(nhacTick, 15000); setTimeout(nhacTick, 2000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') setTimeout(nhacTick, 500); });
  function nhacBanner() {
    var c = nhacCfg(), last = store.get('hoc:last', null), n = streak(), done = studiedToday(), now = new Date();
    var late = c.times.some(function (t) { var p = t.split(':'); return now.getHours() * 60 + now.getMinutes() >= +p[0] * 60 + +p[1]; }) && c.days.indexOf(dayCode(now)) >= 0;
    var kids = [h('b', null, [done ? '✅ Hôm nay bạn đã học rồi' : late ? '⏰ Đến giờ học rồi, hôm nay bạn chưa học bài nào' : '📅 Hôm nay chưa học']),
      h('span', { class: 'muted' }, [n ? ' · 🔥 ' + n + ' ngày liên tiếp' : ''])];
    var row = h('div', { class: 'nh-row' });
    if (last && !done) row.appendChild(h('a', { class: 'btn sm', href: last.href }, ['▶ Học tiếp: ' + last.label]));
    row.appendChild(h('a', { class: 'btn ghost sm', href: '#/nhac' }, ['⏰ Cài giờ nhắc' + (c.notify || store.get('nhac:cal', false) ? ' (' + c.times.join(', ') + ')' : '')]));
    return h('section', { class: 'card nh-ban' + (late && !done ? ' late' : '') }, [h('p', null, kids), row]);
  }
  /* ---------- 🔔 Chuông báo: chuông tổng hợp bằng Web Audio, giọng máy đọc lời nhắc, hoặc ghi âm giọng mình (lưu trong máy).
     Chỉ kêu khi app đang mở trên màn hình (trình duyệt không cho trang web tự phát tiếng lúc đóng); lúc đó chuông của lịch nhắc điện thoại thay thế. ---------- */
  var SOUNDS = [['dingdong', '🔔 Đinh đoong'], ['reo', '⏰ Chuông reo'], ['nhe', '🎐 Chuông gió nhẹ'], ['tang', '🥁 Chiêng'], ['giong', '🗣 Giọng máy đọc lời nhắc'], ['ghiam', '🎙 Ghi âm giọng tôi'], ['tat', '🔇 Không kêu (chỉ thông báo)']];
  var actx = null;
  function audio() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) {} return actx; }
  /* mở khóa âm thanh ở lần chạm đầu tiên, để lúc đến giờ chuông kêu được */
  ['pointerdown', 'keydown'].forEach(function (ev) { window.addEventListener(ev, function un() { audio(); window.removeEventListener(ev, un, true); }, true); });
  function tone(f, t0, dur, vol, type) {
    var a = audio(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain(); o.type = type || 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, a.currentTime + t0); g.gain.exponentialRampToValueAtTime(vol, a.currentTime + t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t0 + dur);
    o.connect(g); g.connect(a.destination); o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + dur + 0.05);
  }
  var recAudio = null;
  /* phát âm báo một lượt rồi gọi cb */
  function playSound(kind, vol, cb) {
    var v = Math.max(0.05, Math.min(1, vol)), c = nhacCfg(); cb = cb || function () {};
    if (kind === 'dingdong') { tone(880, 0, 1.2, v); tone(659, 0.55, 1.6, v); setTimeout(cb, 2300); }
    else if (kind === 'reo') { for (var i = 0; i < 16; i++) tone(i % 2 ? 1180 : 980, i * 0.09, 0.08, v * 0.7, 'square'); setTimeout(cb, 1900); }
    else if (kind === 'nhe') { [1046, 1318, 1568, 2093].forEach(function (f, i) { tone(f, i * 0.22, 1.4, v * 0.6); }); setTimeout(cb, 2300); }
    else if (kind === 'tang') { tone(196, 0, 2.6, v, 'triangle'); tone(392, 0, 1.6, v * 0.4); tone(587, 0.02, 1.2, v * 0.2); setTimeout(cb, 2800); }
    else if (kind === 'giong') {
      if (!window.speechSynthesis) return cb();
      pickVi(); speechSynthesis.cancel();
      utter(c.msg, 'vi-VN', null, function () { return true; }, function () { utter('该学习了！加油！', 'zh-CN', null, function () { return true; }, cb); });
    }
    else if (kind === 'ghiam') {
      var src = store.get('nhac:rec', '');
      if (!src) { tone(880, 0, 1.2, v); setTimeout(cb, 1300); return; }
      try { recAudio && recAudio.pause(); recAudio = new Audio(src); recAudio.volume = v; recAudio.onended = function () { cb(); }; recAudio.onerror = function () { cb(); }; recAudio.play().catch(function () { cb(); }); } catch (e) { cb(); }
    }
    else cb();
  }
  var ringing = null;
  function stopRing() {
    if (!ringing) return;
    ringing.stop = true; clearTimeout(ringing.t);
    try { recAudio && recAudio.pause(); speechSynthesis.cancel(); } catch (e) {}
    if (navigator.vibrate) navigator.vibrate(0);
    ringing.box.remove(); ringing = null;
  }
  /* màn hình đổ chuông: lặp âm báo (tối đa ~1 phút) đến khi bấm Học ngay / Báo lại / Tắt */
  function ringAlarm() {
    var c = nhacCfg(); stopRing();
    var last = store.get('hoc:last', null), end = Date.now() + (c.ringFor || 60) * 1000;
    var box = h('div', { class: 'nh-ring' }, [h('div', { class: 'nh-ring-in card' }, [
      h('div', { class: 'nh-bell' }, ['⏰']), h('h2', null, ['Đến giờ học rồi!']), h('p', null, [c.msg]),
      h('div', { class: 'nh-row' }, [
        h('button', { class: 'btn', on: { click: function () { stopRing(); location.hash = last ? last.href : '#/'; } } }, [last ? '▶ Học ngay: ' + last.label : '▶ Học ngay']),
        h('button', { class: 'btn ghost', on: { click: function () { stopRing(); store.set('nhac:snooze', Date.now() + 5 * 60000); } } }, ['😴 Báo lại sau 5 phút']),
        h('button', { class: 'btn ghost', on: { click: stopRing } }, ['✕ Tắt'])
      ])
    ])]);
    document.body.appendChild(box);
    ringing = { box: box, stop: false, t: null };
    var me = ringing;
    (function loop() {
      if (me.stop || Date.now() > end) return;
      if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate([400, 200, 400]);
      playSound(c.sound || 'dingdong', c.vol == null ? 0.8 : c.vol, function () { if (!me.stop) me.t = setTimeout(loop, 1200); });
    })();
  }
  /* ghi âm lời nhắc (tối đa 15 giây), lưu dạng dataURL trong máy */
  function recorderUI(onChange) {
    var st = h('span', { class: 'muted' }), rec = null, chunks = [], tm = null;
    var bRec = h('button', { class: 'btn ghost sm', on: { click: function () {
      if (rec && rec.state === 'recording') { rec.stop(); return; }
      if (!navigator.mediaDevices || !window.MediaRecorder) { st.textContent = 'Máy này không ghi âm được trong trình duyệt.'; return; }
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) {
        chunks = []; rec = new MediaRecorder(s);
        rec.ondataavailable = function (e) { if (e.data.size) chunks.push(e.data); };
        rec.onstop = function () {
          clearTimeout(tm); s.getTracks().forEach(function (t) { t.stop(); }); bRec.textContent = '🎙 Ghi âm lại';
          var fr = new FileReader(); fr.onload = function () { store.set('nhac:rec', fr.result); st.textContent = '✔ Đã lưu bản ghi âm (' + Math.round(fr.result.length / 1024) + ' KB).'; onChange(); };
          fr.readAsDataURL(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }));
        };
        rec.start(); bRec.textContent = '⏹ Dừng ghi'; st.textContent = '🔴 Đang ghi… nói lời nhắc của bạn (tối đa 15 giây)';
        tm = setTimeout(function () { if (rec.state === 'recording') rec.stop(); }, 15000);
      }, function () { st.textContent = 'Chưa được phép dùng micro. Cho phép micro rồi bấm lại.'; });
    } } }, [store.get('nhac:rec', '') ? '🎙 Ghi âm lại' : '🎙 Bắt đầu ghi âm']);
    var bDel = h('button', { class: 'btn ghost sm', on: { click: function () { store.set('nhac:rec', ''); st.textContent = 'Đã xóa bản ghi âm.'; onChange(); } } }, ['🗑 Xóa']);
    if (store.get('nhac:rec', '')) st.textContent = '✔ Đã có bản ghi âm.';
    return h('div', { class: 'nh-rec' }, [h('div', { class: 'nh-row' }, [bRec, bDel]), st]);
  }
  function soundCard(c, save) {
    var list = h('div', { class: 'nh-snd' }), recBox = h('div');
    function draw() {
      list.innerHTML = '';
      SOUNDS.forEach(function (s) {
        var on = (c.sound || 'dingdong') === s[0];
        list.appendChild(h('button', { class: 'btn sm ' + (on ? '' : 'ghost'), on: { click: function () { c.sound = s[0]; save(); draw(); if (s[0] !== 'tat' && s[0] !== 'ghiam') playSound(s[0], c.vol == null ? 0.8 : c.vol); } } }, [s[1]]));
      });
      recBox.style.display = c.sound === 'ghiam' ? '' : 'none';
    }
    var vol = h('input', { type: 'range', min: 5, max: 100, value: Math.round((c.vol == null ? 0.8 : c.vol) * 100) });
    vol.addEventListener('change', function () { c.vol = vol.value / 100; save(); });
    var dur = h('select', null, [[20, '20 giây'], [60, '1 phút'], [120, '2 phút']].map(function (x) { return h('option', { value: x[0] }, [x[1]]); }));
    dur.value = String(c.ringFor || 60); dur.addEventListener('change', function () { c.ringFor = +dur.value; save(); });
    recBox.appendChild(recorderUI(function () {}));
    draw();
    return h('section', { class: 'card' }, [h('h3', null, ['🔔 Âm báo khi đến giờ']),
      h('p', { class: 'muted' }, ['Chọn chuông (bấm để nghe thử), hoặc để máy đọc lời nhắc, hoặc tự ghi âm giọng mình.']), list, recBox,
      h('div', { class: 'nh-row nh-vol' }, [h('span', null, ['🔊 Âm lượng']), vol, h('span', null, ['Kêu trong']), dur]),
      h('div', { class: 'nh-row' }, [h('button', { class: 'btn ghost', on: { click: ringAlarm } }, ['▶ Thử đổ chuông'])]),
      h('p', { class: 'muted' }, ['Đến giờ mà app đang mở, màn hình hiện ô báo và chuông kêu lặp lại (có rung) đến khi bạn bấm Học ngay, Báo lại 5 phút hoặc Tắt. Khi app đang đóng, trình duyệt không cho trang web tự phát tiếng; lúc đó điện thoại báo bằng chuông của lịch nhắc ở mục 2 (đổi âm báo trong ứng dụng Lịch: iPhone vào Cài đặt › Âm thanh › Thông báo lịch; Android vào Google Lịch › Cài đặt › Thông báo).'])]);
  }

  function reminderView() {
    crumb.textContent = ' › Nhắc học bài';
    app.innerHTML = '';
    var c = nhacCfg();
    function save() { store.set('nhac', c); nhacSync(c); }
    app.appendChild(h('section', { class: 'hero' }, [h('h1', null, ['⏰ Nhắc học bài']), h('p', { class: 'muted' }, ['Chọn giờ và ngày học, rồi thêm lịch nhắc vào điện thoại. Lịch nhắc của điện thoại báo đúng giờ kể cả khi app đang đóng.'])]));
    /* giờ & ngày */
    var tl = h('div', { class: 'nh-times' }), dl = h('div', { class: 'nh-days' });
    function drawTimes() {
      tl.innerHTML = '';
      c.times.forEach(function (t, i) {
        var inp = h('input', { type: 'time', value: t, class: 'nh-time' });
        inp.addEventListener('change', function () { if (inp.value) { c.times[i] = inp.value; c.times.sort(); save(); drawTimes(); } });
        tl.appendChild(h('span', { class: 'nh-t' }, [inp, c.times.length > 1 ? h('button', { class: 'btn ghost sm', title: 'Bỏ giờ này', on: { click: function () { c.times.splice(i, 1); save(); drawTimes(); } } }, ['✕']) : null]));
      });
      if (c.times.length < 4) tl.appendChild(h('button', { class: 'btn ghost sm', on: { click: function () { c.times.push('07:00'); c.times.sort(); save(); drawTimes(); } } }, ['＋ Thêm giờ']));
    }
    function drawDays() {
      dl.innerHTML = '';
      DAYS.forEach(function (d) {
        var on = c.days.indexOf(d[0]) >= 0;
        dl.appendChild(h('button', { class: 'btn sm ' + (on ? '' : 'ghost'), on: { click: function () {
          if (on && c.days.length === 1) return;
          c.days = on ? c.days.filter(function (x) { return x !== d[0]; }) : DAYS.map(function (x) { return x[0]; }).filter(function (x) { return x === d[0] || c.days.indexOf(x) >= 0; });
          save(); drawDays();
        } } }, [d[1]]));
      });
    }
    var msg = h('input', { type: 'text', class: 'nh-msg', value: c.msg, maxlength: 120 });
    msg.addEventListener('input', function () { c.msg = msg.value || nhacCfg().msg; save(); });
    drawTimes(); drawDays();
    var nx = h('p', { class: 'nh-next' });
    function drawNext() {
      var now = new Date(), best = null;
      c.times.forEach(function (t) { var d = nextStart(t, c.days); if (!best || d < best) best = d; });
      var same = best && dayKey(best) === dayKey(now), tm = best ? pad2(best.getHours()) + ':' + pad2(best.getMinutes()) : '';
      nx.textContent = best ? '⏭ Lần báo tới: ' + tm + (same ? ' hôm nay' : ' ngày ' + best.getDate() + '/' + (best.getMonth() + 1)) + '. Lúc đó cần mở app (để màn hình sáng) thì chuông mới kêu; app đóng thì chỉ lịch nhắc ở mục 2 báo.' : '';
    }
    drawNext(); setInterval(drawNext, 30000); tl.addEventListener('change', drawNext); dl.addEventListener('click', function () { setTimeout(drawNext, 0); });
    app.appendChild(h('section', { class: 'card' }, [h('h3', null, ['1. Giờ và ngày học']), h('p', { class: 'muted' }, ['Giờ nhắc (tối đa 4 giờ một ngày):']), tl, h('p', { class: 'muted' }, ['Nhắc vào các ngày:']), dl, h('p', { class: 'muted' }, ['Lời nhắc:']), msg, nx]));
    /* lịch điện thoại */
    var ics = h('button', { class: 'btn', on: { click: function () {
      store.set('nhac:cal', true); calOk.textContent = '✔ Đã tạo lịch nhắc. Bấm “Thêm tất cả” / “Thêm” để lưu vào lịch.';
      /* iPhone: mở thẳng dạng data: thì Safari hiện bảng “Thêm tất cả”; máy khác: tải file .ics */
      if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) { location.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(makeIcs(c)); return; }
      var blob = new Blob([makeIcs(c)], { type: 'text/calendar;charset=utf-8' }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'nhac-hoc-tieng-trung.ics'; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      calOk.textContent = '✔ Đã tải file lịch nhắc. Mở file vừa tải (bằng ứng dụng Lịch) và bấm “Thêm” để lưu.';
    } } }, ['📅 Thêm vào lịch (iPhone, lịch của máy)']);
    var gl = h('div', { class: 'nh-row' });
    function drawG() { gl.innerHTML = ''; c.times.forEach(function (t) { gl.appendChild(h('a', { class: 'btn ghost', href: gcalLink(c, t), target: '_blank', rel: 'noopener', on: { click: function () { store.set('nhac:cal', true); } } }, ['🗓 Google Lịch ' + t])); }); }
    drawG(); tl.addEventListener('change', drawG); tl.addEventListener('click', function () { setTimeout(drawG, 0); }); dl.addEventListener('click', function () { setTimeout(drawG, 0); });
    var calOk = h('p', { class: 'muted' });
    app.appendChild(h('section', { class: 'card' }, [h('h3', null, ['2. Thêm lịch nhắc vào điện thoại (nên dùng)']),
      h('p', null, ['• ', h('b', null, ['iPhone']), ': bấm nút dưới, Safari mở lịch nhắc, chọn ', h('b', null, ['“Thêm tất cả”']), '.']),
      h('p', null, ['• ', h('b', null, ['Android']), ': bấm ', h('b', null, ['Google Lịch']), ' (mỗi giờ một nút), rồi bấm ', h('b', null, ['Lưu']), '. Máy Samsung cũng mở được file lịch bằng nút trên.']),
      h('div', { class: 'nh-row' }, [ics]), gl, calOk,
      h('p', { class: 'muted' }, ['Lịch nhắc lặp lại theo ngày bạn chọn, mỗi lần báo kèm đường dẫn mở app. Đổi giờ thì bấm lại nút và xóa lịch cũ trong ứng dụng Lịch.'])]));
    /* thông báo của app */
    var st = h('p', { class: 'muted' }), sk = h('input', { type: 'checkbox' }); sk.checked = c.skip !== false;
    sk.addEventListener('change', function () { c.skip = sk.checked; save(); });
    function drawSt() {
      if (!window.Notification) { st.textContent = 'Trình duyệt này không hỗ trợ thông báo. Trên iPhone cần cài app vào màn hình chính (iOS 16.4 trở lên) rồi mở từ biểu tượng.'; return; }
      st.textContent = c.notify && Notification.permission === 'granted' ? '🔔 Đang bật. App báo đúng giờ khi đang mở hoặc chạy nền; nếu hôm nay đã học thì ' + (c.skip ? 'không báo.' : 'vẫn báo.') : Notification.permission === 'denied' ? 'Bạn đã chặn thông báo. Mở cài đặt trình duyệt / ứng dụng để cho phép lại.' : 'Chưa bật.';
    }
    var nb = h('button', { class: 'btn ghost', on: { click: function () {
      if (!window.Notification) return drawSt();
      if (c.notify && Notification.permission === 'granted') { c.notify = false; save(); nb.textContent = '🔔 Bật thông báo của app'; return drawSt(); }
      Notification.requestPermission().then(function (p) { c.notify = p === 'granted'; save(); if (c.notify) { nb.textContent = '🔕 Tắt thông báo của app'; notifyNow('Đã bật nhắc học lúc ' + c.times.join(', ') + '.'); } drawSt(); });
    } } }, [c.notify && window.Notification && Notification.permission === 'granted' ? '🔕 Tắt thông báo của app' : '🔔 Bật thông báo của app']);
    drawSt();
    app.appendChild(soundCard(c, save));
    app.appendChild(h('section', { class: 'card' }, [h('h3', null, ['3. Thông báo của app (thêm)']),
      h('p', { class: 'muted' }, ['Trình duyệt chỉ cho trang web báo khi app đang mở hoặc vừa chạy nền, nên phần này dùng kèm với lịch nhắc ở trên. Trên Android đã cài app, Chrome còn có thể tự báo nền (máy tự chọn lúc chạy).']),
      h('div', { class: 'nh-row' }, [nb, h('button', { class: 'btn ghost', on: { click: function () {
        if (!window.Notification) return drawSt();
        if (Notification.permission !== 'granted') return Notification.requestPermission().then(function (p) { if (p === 'granted') { c.notify = true; save(); notifyNow('Thông báo thử: app đã báo được rồi ✅'); } drawSt(); });
        notifyNow('Thông báo thử: app đã báo được rồi ✅');
      } } }, ['📣 Thử thông báo'])]), h('label', { class: 'nh-chk' }, [sk, ' Không báo nếu hôm nay đã học']), st]));
    /* tiến độ */
    var ds = store.get('hoc:days', []), cal = h('div', { class: 'nh-cal' }), d = new Date(), set = {};
    ds.forEach(function (x) { set[x] = 1; });
    d.setDate(d.getDate() - 27);
    for (var i = 0; i < 28; i++) { cal.appendChild(h('span', { class: set[dayKey(d)] ? 'on' : '', title: dayKey(d) }, [String(d.getDate())])); d.setDate(d.getDate() + 1); }
    app.appendChild(h('section', { class: 'card' }, [h('h3', null, ['🔥 Chuỗi ngày học: ' + streak() + ' ngày']), h('p', { class: 'muted' }, ['4 tuần gần nhất (ô đỏ là ngày có mở bài học, ôn từ hoặc nghe):']), cal]));
    nhacSync(c);
  }

  /* ---------- màn hình ---------- */
  function route() {
    if (window.speechSynthesis) speechSynthesis.cancel();
    app.classList.remove('wide');
    var parts = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    window.scrollTo(0, 0);
    if (!parts[0]) return home();
    if (parts[0] === 'nhac') return reminderView();
    if (parts[0] === 'nghe') { markStudy(); return playlistView(); }
    if (parts[0] === 'nghe-tu') { markStudy(); return playlistView('tu'); }
    if (parts[0] === 'ngu-phap') return gramLibrary();
    if (parts[0] === 'dien-noi') return speechLibrary();
    if (parts[0] === 's') loadSubject(parts[1], function (sub) {
      if (!sub) return;
      if (parts[2] === 'tu-vung') { markStudy(); return review(sub, parts[3]); }
      if (parts[2]) { var f = findText(sub, parts[2]); if (f) markStudy('#/s/' + sub.id + '/' + f.t.id, sub.name + ' · ' + f.t.title); return f ? textView(sub, f.l, f.t, parts[3] || 'doc', parts[4]) : subjectView(sub); }
      subjectView(sub);
    });
  }
  window.addEventListener('hashchange', route);

  /* ---------- 🔍 tìm bài khóa trong mọi môn: theo tên bài, tên chương, loại bài, rồi tới nội dung ---------- */
  function fold(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd'); }
  function loadAll(cb) {
    var ids = SUBJECTS.map(function (s) { return s.id; }).filter(function (id) { return !DB[id]; });
    (function next(i) { if (i >= ids.length) return cb(); loadSubject(ids[i], function () { next(i + 1); }); })(0);
  }
  function searchBox() {
    var inp = h('input', { type: 'search', class: 'sx-in', placeholder: '🔍 Tìm bài khóa: tên bài, chữ Hán, tiếng Việt…', autocomplete: 'off' });
    var out = h('div', { class: 'sx-out' }), ready = false, waiting = false;
    inp.value = store.get('sx', '');
    function run() {
      var q = inp.value.trim(); store.set('sx', q); out.innerHTML = '';
      if (!q) return;
      if (!ready) { out.appendChild(h('p', { class: 'muted' }, ['Đang tải danh sách bài…'])); if (!waiting) { waiting = true; loadAll(function () { ready = true; run(); }); } return; }
      /* "bài 2", "chương 3": lọc đúng số bài, phần chữ còn lại tìm như thường */
      var fqs = fold(q), num = null;
      fqs = fqs.replace(/(?:^|\s)(?:bai|chuong|ch\.?)\s*(\d+)(?=\s|$)/, function (_, n) { num = n; return ' '; }).trim();
      var fq = fqs.replace(/\s+/g, ''), terms = fqs.split(/\s+/).filter(Boolean), hit = [], body = [];
      function inT(s) { var f = fold(s); return f.replace(/\s+/g, '').indexOf(fq) >= 0 || terms.length > 0 && terms.every(function (x) { return f.indexOf(x) >= 0; }); }
      SUBJECTS.forEach(function (s) {
        var sub = DB[s.id]; if (!sub) return;
        sub.lessons.forEach(function (l) {
          l.texts.forEach(function (t) {
            var r = { s: sub, l: l, t: t };
            if (num !== null) { if (String(l.n) !== num) return; if (!fq) return hit.push(r); }
            if (inT(t.title) || inT(l.title) || inT(t.kind) || inT(sub.name)) return hit.push(r);
            /* không trúng tên thì tìm trong nội dung (chỉ khi gõ chữ Hán, ít nhất 2 chữ) */
            if (/[一-鿿]{2,}/.test(q)) {
              var txt = (t.zh || t.p).join(''), k = txt.indexOf(q);
              if (k >= 0) { r.snip = txt.slice(Math.max(0, k - 14), k + q.length + 14); body.push(r); }
            }
          });
        });
      });
      if (!hit.length && !body.length) { out.appendChild(h('p', { class: 'muted' }, ['Không thấy bài nào khớp “' + q + '”.'])); return; }
      function row(r) {
        var a = h('a', { class: 'trow sx-row', href: '#/s/' + r.s.id + '/' + r.t.id }, [
          h('span', { class: 'tag' }, [r.s.name]),
          h('span', { class: 'tt' }, [h('span', { class: 'muted' }, [(r.s.read ? 'Chương ' : 'Bài ') + r.l.n + (r.l.title ? ' · ' : '')]), r.l.title ? h('span', { class: 'zh muted' }, [r.l.title + ' › ']) : null, h('b', { class: 'zh' }, [r.t.title]),
            r.snip ? h('span', { class: 'zh sx-snip', html: '…' + esc(r.snip).split(esc(q)).join('<mark>' + esc(q) + '</mark>') + '…' }) : null]),
          r.t.kind ? h('span', { class: 'muted pl-kind zh' }, [r.t.kind]) : null
        ]);
        return a;
      }
      out.appendChild(h('p', { class: 'muted sx-n' }, [hit.length + ' bài trùng tên' + (body.length ? ', ' + body.length + ' bài có “' + q + '” trong nội dung' : '')]));
      hit.slice(0, 60).forEach(function (r) { out.appendChild(row(r)); });
      if (body.length) { out.appendChild(h('p', { class: 'muted sx-n' }, ['Trong nội dung bài:'])); body.slice(0, 40).forEach(function (r) { out.appendChild(row(r)); }); }
    }
    var tm = null;
    inp.addEventListener('input', function () { clearTimeout(tm); tm = setTimeout(run, 200); });
    inp.addEventListener('focus', function () { if (!ready && !waiting) { waiting = true; loadAll(function () { ready = true; if (inp.value.trim()) run(); }); } });
    if (inp.value.trim()) run();
    return h('section', { class: 'card sx' }, [inp, out]);
  }
  function home() {
    crumb.textContent = '';
    app.innerHTML = '';
    app.appendChild(h('section', { class: 'hero' }, [
      h('h1', null, ['Chọn môn học']),
      h('p', null, ['Mỗi môn đi theo đúng sách: bài tập trong sách app tự chấm, kèm luyện nghe, nói, ghép câu, phân tích câu và viết.'])
    ]));
    app.appendChild(nhacBanner());
    app.appendChild(searchBox());
    function grid(list) {
      var g = h('div', { class: 'grid' });
      list.forEach(function (s) {
        g.appendChild(h('a', { class: 'card subj', href: '#/s/' + s.id }, [
          h('div', { class: 'big zh' }, [s.skill]), h('h2', null, [s.name]), h('p', { class: 'zh muted' }, [s.book])
        ]));
      });
      return g;
    }
    app.appendChild(h('a', { class: 'card pl-cta', href: '#/nghe' }, [h('b', null, ['🎧 Nghe nhiều bài liên tục']), h('span', { class: 'muted' }, [' Chọn bài khóa ở nhiều môn, máy đọc nối tiếp, từ khó được nhắc nghĩa.'])]));
    app.appendChild(h('a', { class: 'card pl-cta', href: '#/nghe-tu' }, [h('b', null, ['🔤 Nghe từ vựng nhiều bài']), h('span', { class: 'muted' }, [' Chọn bài ở nhiều môn, máy đọc từng từ mới bằng tiếng Trung rồi nghĩa tiếng Việt.'])]));
    app.appendChild(h('a', { class: 'card pl-cta', href: '#/ngu-phap' }, [h('b', null, ['📚 Kho ngữ pháp']), h('span', { class: 'muted' }, [' Mọi điểm ngữ pháp của 3 môn thương mại và Khẩu ngữ 4, xếp từ cơ bản đến nâng cao, mỗi điểm giải thích một lần.'])]));
    app.appendChild(h('a', { class: 'card pl-cta', href: '#/dien-noi' }, [h('b', null, ['🎤 Luyện diễn nói']), h('span', { class: 'muted' }, [' Nâng cao cho Khẩu ngữ 3, 4 và các môn thương mại: nối từ, nối câu, văn viết – văn nói, diễn thuyết, trình bày nói.'])]));
    app.appendChild(grid(SUBJECTS.filter(function (s) { return !s.nc; })));
    var adv = SUBJECTS.filter(function (s) { return s.nc; });
    if (adv.length) {
      app.appendChild(h('h2', { class: 'sec' }, ['🌟 Môn nâng cao']));
      app.appendChild(h('p', { class: 'muted' }, ['Đọc mở rộng ngoài chương trình: văn hay, nhiều từ mới, dùng để nâng vốn từ và luyện nói, viết.']));
      app.appendChild(grid(adv));
    }
  }

  function subjectView(sub) {
    crumb.textContent = ' › ' + sub.name;
    app.innerHTML = '';
    var due = dueWords(sub).length;
    app.appendChild(h('section', { class: 'hero' }, [
      h('h1', null, [sub.name]), h('p', { class: 'zh muted' }, [sub.book]),
      h('a', { class: 'btn', href: '#/s/' + sub.id + '/tu-vung' }, ['🃏 Ôn từ vựng hôm nay (' + due + ')'])
    ]));
    sub.lessons.forEach(function (l) {
      var box = h('details', { class: 'card lesson', open: true });
      box.appendChild(h('summary', null, [h('b', null, [(sub.read ? 'Chương ' : 'Bài ') + l.n]), ' ', h('span', { class: 'zh' }, [l.title || ''])]));
      var ul = h('div', { class: 'texts' });
      l.texts.forEach(function (t) {
        var b = bestOf(sub.id, t.id);
        ul.appendChild(h('a', { class: 'trow', href: '#/s/' + sub.id + '/' + t.id }, [
          h('span', { class: 'tag' }, [t.kind || '']), h('span', { class: 'zh tt' }, [t.title]),
          sub.read ? h('span', { class: 'score' + (store.get('seen:' + sub.id + ':' + t.id, 0) ? ' good' : '') }, [store.get('seen:' + sub.id + ':' + t.id, 0) ? '✓ đã đọc' : '–'])
            : h('span', { class: 'score' + (b && b.pct >= 80 ? ' good' : '') }, [b ? b.pct + '%' : '–'])
        ]));
      });
      ul.appendChild(h('a', { class: 'trow sub', href: '#/s/' + sub.id + '/tu-vung/' + l.n }, ['🃏 Từ vựng ' + (sub.read ? 'chương ' : 'bài ') + l.n]));
      box.appendChild(ul); app.appendChild(box);
    });
  }

  var TABS = [['doc', '📖 Đọc'], ['bt', '✍ Bài tập sách'], ['tu', '🃏 Từ vựng'], ['nghe', '🎧 Nghe'], ['noi', '🗣 Nói'], ['cau', '🧩 Câu & đoạn'], ['nc', '🔬 Nâng cao'], ['viet', '📝 Viết']];
  function textView(sub, l, t, tab, anchor) {
    crumb.innerHTML = ' › <a href="#/s/' + sub.id + '">' + esc(sub.name) + '</a> › ' + (sub.read ? 'Chương ' : 'Bài ') + l.n;
    app.innerHTML = '';
    app.appendChild(h('div', { class: 'thead' }, [
      h('span', { class: 'tag' }, [t.kind || '']), h('h1', { class: 'zh' }, [t.title]),
      t.words || t.time ? h('span', { class: 'muted' }, [(t.words ? 'khoảng ' + t.words + ' chữ' : '') + (t.words && t.time ? ' · ' : '') + (t.time ? 'thời gian tham khảo ' + t.time + ' phút' : '')]) : null
    ]));
    var nav = h('nav', { class: 'tabs' });
    (sub.read ? TABS.filter(function (x) { return x[0] === 'doc' || x[0] === 'tu'; }) : TABS).forEach(function (x) { nav.appendChild(h('a', { href: '#/s/' + sub.id + '/' + t.id + '/' + x[0], class: x[0] === tab ? 'on' : '' }, [sub.listen && x[0] === 'doc' ? '🎧 Bài nghe' : x[1]])); });
    app.appendChild(nav);
    var body = h('div', { class: 'tabbody' }); app.appendChild(body);
    ({ doc: tabRead, bt: tabBook, tu: tabWords, nghe: tabListen, noi: tabSpeak, cau: tabSentence, nc: tabAdvanced, viet: tabWrite }[tab] || tabRead)(sub, l, t, body);
    if (anchor) { var at = document.getElementById('gp-' + anchor); if (at) { at.open = true; at.classList.add('flash'); setTimeout(function () { at.scrollIntoView({ block: 'start' }); }, 30); } }
    /* nút sang văn bản tiếp theo */
    var all = []; sub.lessons.forEach(function (x) { x.texts.forEach(function (y) { all.push(y); }); });
    var i = all.indexOf(t), nx = h('div', { class: 'pager' });
    if (all[i - 1]) nx.appendChild(h('a', { class: 'btn ghost', href: '#/s/' + sub.id + '/' + all[i - 1].id + '/' + tab }, ['‹ ' + all[i - 1].title]));
    if (all[i + 1]) nx.appendChild(h('a', { class: 'btn ghost', href: '#/s/' + sub.id + '/' + all[i + 1].id + '/' + tab }, [all[i + 1].title + ' ›']));
    app.appendChild(nx);
  }

  /* đoạn văn có gạch dưới từ chú thích; chạm vào để xem nghĩa */
  function paraHtml(p, notes, blankFn) {
    var s = esc(p);
    (notes || []).slice().sort(function (a, b) { return b[0].length - a[0].length; }).forEach(function (n, k) {
      s = s.replace(esc(n[0]), '\u0001' + k + '\u0002');
    });
    s = s.replace(/\u0001(\d+)\u0002/g, function (_, k) { var n = notes.slice().sort(function (a, b) { return b[0].length - a[0].length; })[k]; return '<span class="nw" data-g="' + esc(n[1] + ' · ' + n[2]) + '">' + esc(n[0]) + '</span>'; });
    return s.replace(/\{(\d+)\}/g, function (_, n) { return blankFn ? blankFn(+n) : '<span class="blank">' + n + '</span>'; });
  }
  function bindGloss(root) {
    root.addEventListener('click', function (e) {
      var w = e.target.closest('.nw'); if (!w) return;
      var old = root.querySelector('.gloss'); if (old) old.remove();
      var g = h('span', { class: 'gloss' }, [w.getAttribute('data-g')]); w.after(g);
      setTimeout(function () { g.remove(); }, 4000);
    });
  }

  /* bỏ tên người nói ("男：", "A：") trước khi máy đọc */
  function spoken(s) { return plain(s).replace(/(^|[。！？”\s])[^\s：:，。！？]{1,4}[：:]/g, '$1'); }
  function listenBar(t) {
    return h('div', { class: 'bar' }, [h('button', { class: 'btn', on: { click: function () { speak(spoken(t.p.join('\n'))); } } }, ['🔊 Nghe bài']),
      h('button', { class: 'btn ghost', on: { click: function () { speechSynthesis.cancel(); } } }, ['⏹ Dừng']), rateCtl()]);
  }
  function tabListenText(sub, l, t, body) {
    body.appendChild(h('p', { class: 'tip' }, [t.tip || 'Nghe cả bài 2 lần, không nhìn chữ. Sang tab Bài tập sách làm bài (ở đó cũng có nút nghe), chấm xong mới mở bài khóa ra đối chiếu. Chỉnh tốc độ đọc ở tab Nghe.']));
    body.appendChild(listenBar(t));
    /* môn nghe có bài giảng tiếng Việt: để đóng sẵn, nghe và làm bài xong mới mở */
    if (t.vi) { var lec = viLecture(t); lec.open = false; body.appendChild(lec); }
    var art = h('article', { class: 'zh reading pre', hidden: true });
    t.p.forEach(function (p, i) {
      var pp = h('p', { html: '<span class="pn">[' + (i + 1) + ']</span>' + paraHtml(p, t.notes) });
      pp.insertBefore(h('button', { class: 'btn ghost sm', on: { click: function () { speak(spoken(p)); } } }, ['🔊']), pp.firstChild);
      art.appendChild(pp);
    });
    if (t.src) art.appendChild(h('p', { class: 'src' }, [t.src]));
    bindGloss(art);
    body.appendChild(h('button', { class: 'btn ghost', on: { click: function () { art.hidden = !art.hidden; this.textContent = art.hidden ? '👁 Hiện bài khóa' : '🙈 Ẩn bài khóa'; } } }, ['👁 Hiện bài khóa']));
    body.appendChild(art);
    if (t.notes && t.notes.length) {
      var nl = h('dl', { class: 'notes' });
      t.notes.forEach(function (n) { nl.appendChild(h('dt', { class: 'zh' }, [n[0]])); nl.appendChild(h('dd', null, [n[1] + ' · ' + n[2]])); });
      body.appendChild(h('details', { class: 'card' }, [h('summary', null, ['Từ mới (' + t.notes.length + ')']), nl]));
    }
  }
  /* sách đọc (sub.read): chỉ có văn bản, từ khó gạch chân, câu khó tô nền (t.hard:[[câu, giải thích, dịch]]) và ô tổng hợp từ vựng cuối trang */
  function tabReader(sub, l, t, body) {
    app.classList.add('wide'); document.body.classList.remove('rd-open');
    store.set('seen:' + sub.id + ':' + t.id, Date.now());
    body.appendChild(h('div', { class: 'bar' }, [h('button', { class: 'btn ghost', on: { click: function () { speak(plain(t.p.join(''))); } } }, ['🔊 Nghe cả trang']), h('button', { class: 'btn ghost', on: { click: function () { speechSynthesis.cancel(); } } }, ['⏸']), rateCtl()]));
    body.appendChild(h('p', { class: 'tip' }, ['Sách đọc: đọc liền một mạch. Chạm từ gạch chân để xem nghĩa (từ đó cũng sáng lên trong ô từ vựng bên cạnh; trên điện thoại bấm nút 📒). Chạm câu tô nền ①② để xem giải thích và bản dịch. Ôn thẻ từ ở tab Từ vựng.']));
    var hard = t.hard || [], art = h('article', { class: 'zh reading' });
    t.p.forEach(function (p, i) {
      var s = p;
      hard.forEach(function (x, k) { s = s.replace(x[0], '\u0003' + k + '\u0004' + x[0] + '\u0005'); });
      var html = paraHtml(s, t.notes).replace(/\u0003(\d+)\u0004/g, function (_, k) { return '<span class="hs" data-k="' + k + '"><sup>' + '①②③④⑤⑥⑦⑧⑨⑩'.charAt(+k) + '</sup>'; }).replace(/\u0005/g, '</span>');
      art.appendChild(h('p', { html: html }));
    });
    if (t.src) art.appendChild(h('p', { class: 'src' }, [t.src]));
    bindGloss(art);
    art.addEventListener('click', function (e) {
      if (e.target.closest('.nw')) return;
      var w = e.target.closest('.hs'); if (!w) return;
      var para = w.closest('p'), k = +w.getAttribute('data-k'), old = para.nextElementSibling;
      if (old && old.classList.contains('hs-x') && old.getAttribute('data-k') == k) { old.remove(); return; }
      if (old && old.classList.contains('hs-x')) old.remove();
      para.after(hsBox(hard[k], k, 'hs-x'));
    });
    var wrap = h('div', { class: 'rd-wrap' }, [art]), side = h('aside', { class: 'rd-side' });
    if (t.notes && t.notes.length) {
      var nl = h('dl', { class: 'notes' });
      t.notes.forEach(function (n) { nl.appendChild(h('dt', { class: 'zh', 'data-w': n[0] }, [n[0]])); nl.appendChild(h('dd', null, [n[1] + ' · ' + n[2]])); });
      side.appendChild(h('h3', null, ['📒 Từ vựng trang này (' + t.notes.length + ')']));
      side.appendChild(nl);
      /* chạm từ trong bài thì tô từ đó trong ô từ vựng */
      art.addEventListener('click', function (e) {
        var w = e.target.closest('.nw'); if (!w) return;
        side.querySelectorAll('.on').forEach(function (x) { x.classList.remove('on'); });
        var dt = side.querySelector('dt[data-w="' + w.textContent.replace(/"/g, '') + '"]');
        if (dt) { dt.classList.add('on'); dt.nextSibling.classList.add('on'); if (getComputedStyle(side).position === 'sticky') dt.scrollIntoView({ block: 'nearest' }); }
      });
      wrap.appendChild(side);
      body.appendChild(h('button', { class: 'btn rd-fab', on: { click: function () { document.body.classList.toggle('rd-open'); } } }, ['📒']));
      side.appendChild(h('button', { class: 'btn ghost sm rd-close', on: { click: function () { document.body.classList.remove('rd-open'); } } }, ['Đóng']));
    }
    body.appendChild(wrap);
    if (hard.length) {
      var hc = h('details', { class: 'card' }, [h('summary', null, ['🧩 Câu khó trang này (' + hard.length + ')'])]);
      hard.forEach(function (x, k) { hc.appendChild(hsBox(x, k, '')); });
      body.appendChild(hc);
    }
  }
  function hsBox(x, k, cls) {
    return h('div', { class: 'hs-box ' + cls, 'data-k': k }, [
      h('p', { class: 'zh' }, [h('b', null, ['①②③④⑤⑥⑦⑧⑨⑩'.charAt(k) + ' ']), x[0]]),
      h('p', { html: esc(x[1]).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>') }),
      x[2] ? h('p', { class: 'muted' }, ['→ ' + x[2]]) : null
    ]);
  }
  function tabRead(sub, l, t, body) {
    if (t.gp) return tabGramPoints(sub, l, t, body);
    if (t.dn) return tabDienNoi(sub, l, t, body);
    if (sub.read) return tabReader(sub, l, t, body);
    if (sub.listen) return tabListenText(sub, l, t, body);
    var timer = null, start = 0, chars = t.p.join('').replace(/[^\u4e00-\u9fff]/g, '').length;
    var clock = h('span', { class: 'clock' }, ['0:00']);
    var btn = h('button', { class: 'btn', on: { click: function () {
      if (!timer) { start = Date.now(); timer = setInterval(function () { var s = Math.floor((Date.now() - start) / 1000); clock.textContent = Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }, 500); btn.textContent = '⏹ Đọc xong'; }
      else { clearInterval(timer); timer = null; var sec = (Date.now() - start) / 1000, sp = Math.round(chars / sec * 60); btn.textContent = '⏱ Bấm giờ lại';
        res.textContent = 'Tốc độ: ' + sp + ' chữ/phút. ' + (sp >= 250 ? 'Rất tốt, đúng tốc độ cao cấp.' : sp >= 180 ? 'Khá, mục tiêu cao cấp là khoảng 250 chữ/phút.' : 'Hơi chậm, đọc lướt thêm để quen ý chính.');
        var log = store.get('speed:' + sub.id, []); log.push(sp); store.set('speed:' + sub.id, log.slice(-50)); }
    } } }, ['⏱ Bấm giờ đọc']);
    var res = h('p', { class: 'muted' });
    var tip = { '精读': 'Đọc kỹ: hiểu từng câu, đoán nghĩa từ mới qua ngữ cảnh.', '通读': 'Đọc thông: đọc liền một mạch, nắm ý chính và quan điểm tác giả.', '略读': 'Đọc lướt: chỉ tìm ý chính từng đoạn, không dừng ở từ khó.', '查读': 'Đọc tra cứu: đọc câu hỏi trước rồi tìm nhanh thông tin.', '理论': 'Lý thuyết: nắm khái niệm, đặc điểm và bố cục (标题 · 称呼 · 正文 · 落款) trước khi xem văn mẫu.', '范文': 'Văn mẫu: chú ý vị trí từng phần và các câu mở/kết cố định, rồi sang tab Viết để bắt chước.', '内容链接': 'Bài đọc thêm: lấy ý và số liệu ở đây làm dẫn chứng khi thảo luận.', '游记': 'Du ký: văn giàu hình ảnh và thành ngữ. Đọc lướt lấy thông tin (năm, số liệu, địa danh) trước, rồi đọc lại để học cách miêu tả.', '专题': 'Chuyên đề: mỗi đoạn một địa danh, chú ý câu mở đầu đoạn và các từ đánh giá.', '概述': 'Khái quát văn học sử: đọc bài giảng tiếng Việt trước để nắm mốc thời gian, trào lưu, tác giả; rồi đọc nguyên văn, chạm từ gạch chân để xem nghĩa.', '作品': 'Tác phẩm: đọc to nguyên văn (bấm 🔊), đối chiếu phiên âm Hán Việt và dịch nghĩa trong bài giảng, rồi học thuộc những câu hay.', '作家': 'Tác giả: ghi nhớ năm sinh – mất, tên thật, quê quán, tác phẩm tiêu biểu; đây là phần hay ra đề điền trống.', '赏析': 'Thưởng thức: đọc phần phân tích, chú ý thuật ngữ (双声, 叠韵, 起兴…) và tự tóm tắt bằng tiếng Trung.', '复习': 'Tổng ôn: đọc to ba đoạn niên biểu cho thuộc, rồi làm bài tập trộn của cả môn.', '会话': 'Hội thoại thương mại: đọc bài giảng tiếng Việt để nắm diễn biến đàm phán, nghe và đọc to từng lượt lời, học thuộc các câu xã giao và thành ngữ in đậm.', '语言点': 'Ngữ pháp của tập: đọc phần giải thích, nghe các câu ví dụ, rồi làm bài tập đổi câu và điền từ.', '阅读理解': 'Đọc hiểu: đọc phần ý chính tiếng Việt trước, rồi đọc nguyên văn tìm số liệu, mốc thời gian và làm câu đúng sai.', '商务背景': 'Bối cảnh thương mại: văn bản luật và thông lệ quốc tế. Nắm các thuật ngữ và ai chịu trách nhiệm gì; nội dung là bản cũ, chỉ để học từ ngữ.', '作者': 'Tác giả: đọc bài giảng tiếng Việt để nắm năm sinh – mất, tên thật, tác phẩm tiêu biểu và tóm tắt tác phẩm; phần này hay ra đề điền trống.', '选文': 'Trích giảng: đọc bài giảng tiếng Việt (bố cục, nhân vật, nghệ thuật) trước, rồi đọc to nguyên văn, chạm từ gạch chân để xem nghĩa; học các câu hay ở tab Nâng cao.', '思考题': 'Câu hỏi suy nghĩ: tự trả lời bằng tiếng Trung trước, rồi so với gợi ý; chú ý thuật ngữ phân tích (线索、首尾呼应、对比、衬托…).', '生活短剧': 'Kịch ngắn: đọc phân vai cho vui, chú ý khẩu ngữ, thành ngữ và cái “nút” gây cười ở cuối.' }[t.kind] || (/^课文[一二三]$/.test(t.kind) && /^ky[34]$/.test(sub.id) ? 'Khẩu ngữ: đọc to bài khóa, học các mẫu câu 表达方式 ở tab Nâng cao, rồi luyện nói ở tab Nói.' : '');
    if (!t.zh) body.appendChild(h('div', { class: 'bar' }, [btn, clock, h('button', { class: 'btn ghost', on: { click: function () { speak(plain(t.p.join(''))); } } }, ['🔊 Nghe cả bài']), h('button', { class: 'btn ghost', on: { click: function () { speechSynthesis.cancel(); } } }, ['⏸']), rateCtl()]));
    if (t.zh) return tabGrammar(sub, l, t, body);
    if (tip) body.appendChild(h('p', { class: 'tip' }, [tip]));
    if (t.vi) body.appendChild(viLecture(t));
    body.appendChild(res);
    var art = h('article', { class: 'zh reading' + (t.fmt ? ' fmt' : '') });
    t.p.forEach(function (p, i) { art.appendChild(t.fmt ? h('p', { class: t.fmt[i], html: paraHtml(p, t.notes) }) : h('p', { html: '<span class="pn">[' + (i + 1) + ']</span>' + paraHtml(p, t.notes) })); });
    if (t.src) art.appendChild(h('p', { class: 'src' }, [t.src]));
    bindGloss(art); body.appendChild(art);
    if (t.notes && t.notes.length) {
      var nl = h('dl', { class: 'notes' });
      t.notes.forEach(function (n) { nl.appendChild(h('dt', { class: 'zh' }, [n[0]])); nl.appendChild(h('dd', null, [n[1] + ' · ' + n[2]])); });
      body.appendChild(h('details', { class: 'card' }, [h('summary', null, ['Chú thích từ (' + t.notes.length + ')']), nl]));
    }
  }

  /* ---------- ngữ pháp từng bài (t.gp): mỗi điểm một thẻ, xếp Cơ bản → Trung cấp → Nâng cao.
     Điểm đã giảng ở bài khác ({ref}) chỉ hiện tóm tắt + câu trong bài này + link tới nơi giảng đầy đủ. ---------- */
  var LV = ['', 'Cơ bản', 'Trung cấp', 'Nâng cao'];
  function bold(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }
  function sayRow(z, vi) {
    return h('p', { class: 'gp-ex' }, [h('button', { class: 'btn ghost sm', on: { click: function () { speak(spoken(z)); } } }, ['🔊']), ' ', h('span', { class: 'zh' }, [z]), vi ? h('span', { class: 'muted gp-vi' }, [vi]) : null]);
  }
  function gpHref(r) { return '#/s/' + r.s + '/' + r.t + '/doc/' + r.id; }
  function gpCard(p, here) {
    var d = h('details', { class: 'card gp lv' + p.lv, id: 'gp-' + (p.id || p.ref), open: true });
    d.appendChild(h('summary', null, [h('span', { class: 'gp-lv' }, [LV[p.lv]]), ' ', h('b', { class: 'zh' }, [p.h]), ' ', h('span', { class: 'muted' }, [p.g])]));
    if (p.ref) {
      d.appendChild(h('p', { class: 'gp-ref' }, ['↪ Điểm này đã giảng đầy đủ ở ', h('a', { href: gpHref({ s: p.home.s, t: p.home.t, id: p.ref }) }, [p.home.name + ' · Bài ' + p.home.n]), '. Bấm để xem cấu trúc, cách dùng và lỗi hay gặp.']));
      if (p.s) d.appendChild(h('p', { class: 'gp-s zh' }, [p.s]));
    } else {
      d.appendChild(h('div', { class: 'gp-sec' }, [h('h5', null, ['Cấu trúc']), h('p', { class: 'gp-s zh', html: bold(p.s) })]));
      d.appendChild(h('div', { class: 'gp-sec' }, [h('h5', null, ['Ý nghĩa & cách dùng']), h('p', { html: bold(p.m) })]));
      if (p.u) d.appendChild(h('div', { class: 'gp-sec' }, [h('h5', null, [p.ul || 'Trong văn bản / giao tiếp thương mại']), h('p', { html: bold(p.u) })]));
    }
    if (p.b && p.b.length) d.appendChild(h('div', { class: 'gp-sec' }, [h('h5', null, [p.ref ? 'Câu trong bài này' : 'Ví dụ trong bài']) ].concat(p.b.map(function (z) { return sayRow(z); }))));
    if (!p.ref) {
      if (p.e && p.e.length) d.appendChild(h('div', { class: 'gp-sec' }, [h('h5', null, ['Ví dụ thêm'])].concat(p.e.map(function (x) { return sayRow(x[0], x[1]); }))));
      if (p.x && p.x.length) d.appendChild(h('div', { class: 'gp-sec' }, [h('h5', null, ['Lỗi thường gặp'])].concat(p.x.map(function (x) {
        return h('div', { class: 'gp-err' }, [h('p', { class: 'zh bad' }, ['✗ ' + x[0]]), h('p', { class: 'zh good' }, ['✓ ' + x[1]]), x[2] ? h('p', { class: 'muted', html: bold(x[2]) }) : null]);
      }))));
      if (p.c) d.appendChild(h('div', { class: 'gp-sec' }, [h('h5', null, ['Phân biệt / mở rộng']), h('p', { html: bold(p.c) })]));
      if (p.also && p.also.length) d.appendChild(h('p', { class: 'muted gp-also' }, ['Cũng gặp ở: '].concat(p.also.map(function (a, i) { return h('span', null, [i ? ' · ' : '', h('a', { href: '#/s/' + a.s + '/' + a.t + '/doc/' + p.id }, [a.name + ' bài ' + a.n])]); }))));
    }
    return d;
  }
  function tabGramPoints(sub, l, t, body) {
    body.appendChild(h('p', { class: 'tip' }, ['Ngữ pháp của bài, xếp từ cơ bản đến nâng cao. Đọc cấu trúc, bấm 🔊 nghe câu ví dụ, xem lỗi hay gặp; điểm có dấu ↪ đã giảng ở bài khác, bấm link để tới đó. Làm bài ở tab Bài tập sách, đặt câu ở tab Nâng cao.']));
    if (t.intro) body.appendChild(h('p', { class: 'card', html: bold(t.intro) }));
    var nav = h('div', { class: 'gp-toc' });
    t.gp.forEach(function (p) { nav.appendChild(h('a', { href: '#/s/' + sub.id + '/' + t.id + '/doc/' + (p.id || p.ref), class: 'lv' + p.lv }, [(p.ref ? '↪ ' : '') + p.h])); });
    body.appendChild(nav);
    [1, 2, 3].forEach(function (lv) {
      var ps = t.gp.filter(function (p) { return p.lv === lv; }); if (!ps.length) return;
      body.appendChild(h('h3', { class: 'gp-h' }, [LV[lv]]));
      ps.forEach(function (p) { body.appendChild(gpCard(p)); });
    });
    body.appendChild(h('section', { class: 'card' }, [h('div', { class: 'bar' }, [h('button', { class: 'btn ghost', on: { click: function () { speak(t.zh.map(spoken).join('')); } } }, ['🔊 Nghe tất cả câu ví dụ']), h('button', { class: 'btn ghost', on: { click: function () { speechSynthesis.cancel(); } } }, ['⏸']), rateCtl()])]));
  }
  /* 📚 kho ngữ pháp: mọi điểm được giảng đầy đủ (không tính link) ở các môn có phần ngữ pháp t.gp */
  function gramLibrary() {
    crumb.textContent = ' › Kho ngữ pháp';
    app.innerHTML = '';
    app.appendChild(h('section', { class: 'hero' }, [h('h1', null, ['📚 Kho ngữ pháp']), h('p', { class: 'muted' }, ['Mỗi điểm ngữ pháp chỉ giảng một lần, ở bài nó xuất hiện đầu tiên; các bài sau có link quay về. Gõ để lọc (chữ Hán hoặc tiếng Việt, không dấu cũng được).'])]));
    var inp = h('input', { type: 'search', class: 'sx-in', placeholder: '🔍 Lọc: 除了, nếu, bị động…' }), out = h('div');
    app.appendChild(h('section', { class: 'card sx' }, [inp])); app.appendChild(out);
    out.appendChild(h('p', { class: 'muted' }, ['Đang tải…']));
    var ids = SUBJECTS.map(function (s) { return s.id; }).filter(function (id) { return /^(hntm|dtm|tmns|ky4|tgvh)$/.test(id); });
    var all = [];
    (function next(i) { if (i < ids.length) return loadSubject(ids[i], function () { next(i + 1); }); draw(); })(0);
    function draw() {
      ids.forEach(function (id) { var sub = DB[id]; if (!sub) return; sub.lessons.forEach(function (l) { l.texts.forEach(function (t) { (t.gp || []).forEach(function (p) { if (!p.ref) all.push({ p: p, sub: sub, l: l, t: t, f: fold(p.h + ' ' + p.g + ' ' + p.s) }); }); }); }); });
      inp.addEventListener('input', show); show();
    }
    function show() {
      out.innerHTML = '';
      var q = fold(inp.value.trim());
      [1, 2, 3].forEach(function (lv) {
        var rs = all.filter(function (r) { return r.p.lv === lv && (!q || r.f.indexOf(q) >= 0); }); if (!rs.length) return;
        var box = h('section', { class: 'card' }, [h('h3', null, [LV[lv] + ' (' + rs.length + ')'])]);
        rs.forEach(function (r) { box.appendChild(h('a', { class: 'trow', href: '#/s/' + r.sub.id + '/' + r.t.id + '/doc/' + r.p.id }, [h('span', { class: 'tag' }, [r.sub.name.replace('Hán ngữ thương mại', 'HNTM') + ' · B' + r.l.n]), h('span', { class: 'tt' }, [h('b', { class: 'zh' }, [r.p.h]), ' ', h('span', { class: 'muted' }, [r.p.g])]), r.p.also && r.p.also.length ? h('span', { class: 'score' }, ['+' + r.p.also.length + ' bài']) : null])); });
        out.appendChild(box);
      });
      if (!out.children.length) out.appendChild(h('p', { class: 'muted' }, ['Không có điểm nào khớp.']));
    }
  }

  /* bài giảng tiếng Việt (t.vi): đoạn bắt đầu "## " là tiêu đề, **chữ đậm** */
  function viLecture(t) {
    var box = h('details', { class: 'card vi-lec', open: true }, [h('summary', null, ['📘 Bài giảng tiếng Việt'])]);
    t.vi.forEach(function (p) {
      if (/^## /.test(p)) { box.appendChild(h('h4', null, [p.slice(3)])); return; }
      box.appendChild(h('p', { html: esc(p).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>') }));
    });
    return box;
  }

  /* môn ngữ pháp: phần lý thuyết bằng tiếng Việt (đoạn bắt đầu bằng "## " là tiêu đề), câu ví dụ tiếng Trung ở t.zh */
  function tabGrammar(sub, l, t, body) {
    body.appendChild(h('p', { class: 'tip' }, ['Ngữ pháp: đọc phần kiến thức, chạm vào thuật ngữ gạch chân để xem nghĩa, nghe và đọc to các câu ví dụ, rồi sang tab Bài tập làm từ cơ bản đến nâng cao.']));
    var art = h('article', { class: 'reading gram' });
    t.p.forEach(function (p) { art.appendChild(/^## /.test(p) ? h('h3', { class: 'zh' }, [p.slice(3)]) : h('p', { class: 'zh', html: paraHtml(p, t.notes) })); });
    if (t.src) art.appendChild(h('p', { class: 'src' }, [t.src]));
    bindGloss(art); body.appendChild(art);
    var ex = h('section', { class: 'card' }, [h('h3', null, ['例句 · Câu ví dụ']), h('div', { class: 'bar' }, [h('button', { class: 'btn ghost', on: { click: function () { speak(t.zh.join('')); } } }, ['🔊 Nghe tất cả']), h('button', { class: 'btn ghost', on: { click: function () { speechSynthesis.cancel(); } } }, ['⏸']), rateCtl()])]);
    t.zh.forEach(function (z, i) { ex.appendChild(h('p', { class: 'zh' }, [h('button', { class: 'btn ghost sm', on: { click: function () { speak(spoken(z)); } } }, ['🔊']), ' ' + (i + 1) + '. ' + z])); });
    body.appendChild(ex);
    if (t.notes && t.notes.length) {
      var nl = h('dl', { class: 'notes' });
      t.notes.forEach(function (n) { nl.appendChild(h('dt', { class: 'zh' }, [n[0]])); nl.appendChild(h('dd', null, [n[1] + ' · ' + n[2]])); });
      body.appendChild(h('details', { class: 'card', open: true }, [h('summary', null, ['Thuật ngữ & từ vựng (' + t.notes.length + ')']), nl]));
    }
  }

  /* ---------- 🎤 Luyện diễn nói (t.dn, sinh bởi tools/build_speech.js; kiến thức chung ở data/dn-kit.js) ----------
     Mỗi bài: nối từ tìm trong bài khóa · nối câu (đoạn mẫu) · văn viết ↔ văn nói · diễn thuyết (bài mẫu theo khung) · trình bày nói.
     Phần ghi âm: nói liền (máy chép chữ), tính thời gian, chữ/phút, từ nối đã dùng, rồi chép lệnh nhờ AI chấm. */
  var DNK = window.DN_KIT || { G: {}, C: [], F: {}, K: [] };
  var DN_CAT = {}, DN_RE = null, DN_SKIP = ['还是', '来看', '来说', '上看', '看来', '不是', '就是', '第一', '第二', '而言', '为例', '这样', '那样', '这种', '这类', '相比', '一边', '一是', '二是', '一来', '二来'];
  (function () {
    var parts = {};
    DNK.C.forEach(function (c) { c[0].split('……').forEach(function (w) { w = w.replace(/…/g, ''); if ((w.length >= 2 || w === '却') && DN_SKIP.indexOf(w) < 0) if (!parts[w]) parts[w] = c[3]; }); });
    var ws = Object.keys(parts).sort(function (a, b) { return b.length - a.length; });
    DN_CAT = parts; if (ws.length) DN_RE = new RegExp(ws.map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|'), 'g');
  })();
  /* tô màu từ nối trong một câu (đã esc) */
  function dnHl(s, extra) {
    var e = esc(s);
    if (DN_RE) e = e.replace(DN_RE, function (w) { return '<b class="cn c-' + DN_CAT[w] + '" title="' + esc((DNK.G[DN_CAT[w]] || [''])[1]) + '">' + w + '</b>'; });
    if (extra) e = e.replace(/(这一点|这种|这些|这样|此外|此|其|该)(?![^<]*<\/b>)/g, function (m) { return /此外/.test(m) ? m : '<i class="cn-ref">' + m + '</i>'; });
    return e;
  }
  function dnUsed(txt) {
    var seen = {}, out = [];
    (txt.match(DN_RE || /$^/g) || []).forEach(function (w) { if (!seen[w]) { seen[w] = 1; out.push(w); } });
    return out;
  }
  function regTag(r) { return r ? h('span', { class: 'rg rg-' + r, title: r === 'k' ? 'khẩu ngữ' : 'văn viết' }, [r === 'k' ? '口' : '书']) : null; }
  function dnFormulas(keys) {
    var names = { open: 'Mở đầu (开场白)', view: 'Nêu quan điểm', turn: 'Triển khai, chuyển ý', end: 'Kết bài (结尾)', pres: 'Trình bày, báo cáo', debate: 'Tranh luận (辩论)', biz: 'Phát biểu, đàm phán thương mại' };
    var box = h('details', { class: 'card dn-f' }, [h('summary', null, ['🧰 Mẫu câu dùng được ngay'])]);
    keys.forEach(function (k) {
      if (!DNK.F[k]) return;
      box.appendChild(h('h5', null, [names[k]]));
      DNK.F[k].forEach(function (f) { box.appendChild(sayRow(f[0], f[1])); });
    });
    return box;
  }
  /* ghi âm một bài nói dài: nhận giọng liên tục, đếm giờ, phân tích từ nối; hoặc gõ / dán bài vào ô chữ */
  function dnRecorder(sub, t, key, task, sec) {
    var ta = h('textarea', { class: 'zh', rows: 5, placeholder: 'Bấm 🎙 rồi nói liền một mạch (máy tự chép chữ vào đây), hoặc gõ / dán bài nói của bạn.' });
    ta.value = store.get(key, ''); ta.addEventListener('input', function () { store.set(key, ta.value); });
    var clock = h('span', { class: 'clock' }, ['0:00']), res = h('div', { class: 'dn-res' }), rec = null, t0 = 0, tick = null, spent = store.get(key + ':s', 0);
    var go = h('button', { class: 'btn sm' }, ['🎙 Bắt đầu nói']);
    function stopAll() { if (rec) { rec.onend = null; try { rec.stop(); } catch (e) {} rec = null; } clearInterval(tick); tick = null; go.textContent = '🎙 Nói tiếp'; spent = (Date.now() - t0) / 1000 + spent; store.set(key + ':s', spent); }
    go.addEventListener('click', function () {
      if (tick) { stopAll(); analyse(); return; }
      if (!Rec) { res.textContent = 'Máy này không nhận giọng nói được (dùng Chrome trên Android hoặc máy tính). Bạn vẫn có thể gõ bài vào ô rồi bấm Phân tích.'; return; }
      t0 = Date.now(); go.textContent = '⏹ Dừng';
      tick = setInterval(function () { var s = Math.floor((Date.now() - t0) / 1000 + spent); clock.textContent = Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2) + ' / ' + Math.round(sec / 60) + ' phút'; }, 500);
      (function start() {
        rec = new Rec(); rec.lang = 'zh-CN'; rec.continuous = true; rec.interimResults = false;
        rec.onresult = function (e) { for (var i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) { ta.value += e.results[i][0].transcript.replace(/[。]?$/, '。'); store.set(key, ta.value); } };
        rec.onerror = function (e) { if (e.error === 'not-allowed') { res.textContent = 'Bạn cần cho phép dùng micro.'; stopAll(); } };
        rec.onend = function () { if (tick) start(); };
        try { rec.start(); } catch (e) {}
      })();
    });
    function analyse() {
      var txt = ta.value, n = txt.replace(/[^\u4e00-\u9fff]/g, '').length, used = dnUsed(txt), cats = {};
      used.forEach(function (w) { cats[DN_CAT[w]] = (cats[DN_CAT[w]] || []).concat(w); });
      res.innerHTML = '';
      if (!n) { res.textContent = 'Chưa có nội dung để phân tích.'; return; }
      var sp = spent > 5 ? Math.round(n / spent * 60) : 0;
      res.appendChild(h('p', null, [h('b', null, [n + ' chữ']), spent > 5 ? ' trong ' + Math.round(spent) + ' giây · ' + sp + ' chữ/phút ' + (sp > 240 ? '(hơi nhanh, ngắt nghỉ sau từ nối)' : sp >= 160 ? '(tốc độ tốt)' : '(hơi chậm, tập nói liền ý)') : '', ' · mục tiêu khoảng ' + Math.round(sec / 60 * 200) + ' chữ.']));
      var nc = Object.keys(cats).length;
      res.appendChild(h('p', null, ['Từ nối đã dùng: ' + used.length + ' từ, thuộc ' + nc + ' nhóm. ' + (nc >= 5 ? 'Rất tốt, bài có khung rõ.' : nc >= 3 ? 'Khá, thử thêm nhóm còn thiếu.' : 'Còn ít, bài dễ thành kể lể: thêm 首先 / 其次 / 但是 / 因此 / 总之.')]));
      var ul = h('div', { class: 'chips' });
      Object.keys(DNK.G).forEach(function (c) { ul.appendChild(h('span', { class: 'chip' + (cats[c] ? ' on' : '') }, [DNK.G[c][1] + (cats[c] ? ': ' + cats[c].join('、') : ' ✗')])); });
      res.appendChild(ul);
    }
    var an = h('button', { class: 'btn ghost sm', on: { click: function () { if (tick) stopAll(); analyse(); } } }, ['📊 Phân tích']);
    var ai = h('button', { class: 'btn ghost sm' }, ['🤖 Chép lệnh nhờ AI chấm']);
    ai.addEventListener('click', function () { copy(aiPrompt(task + '\n(Đây là bài NÓI đã chuyển thành chữ: hãy chấm thêm bố cục 开场白–主体–结尾, từ nối, độ phù hợp văn phong nói, và gợi ý câu mở/kết hay hơn.)', ta.value, t), ai); });
    var clr = h('button', { class: 'btn ghost sm', on: { click: function () { if (tick) stopAll(); ta.value = ''; spent = 0; store.set(key, ''); store.set(key + ':s', 0); clock.textContent = '0:00'; res.innerHTML = ''; } } }, ['↺ Làm lại']);
    return h('div', { class: 'dn-rec' }, [h('div', { class: 'bar' }, [go, clock, an, ai, clr]), ta, res]);
  }
  function tabDienNoi(sub, l, t, body) {
    var d = t.dn, biz = /^(hntm|dtm|tmns)$/.test(sub.id);
    body.appendChild(h('p', { class: 'tip' }, ['Luyện diễn nói (nâng cao của bài ' + l.n + '): học từ nối có trong bài khóa → xem cách nối câu thành đoạn → đổi văn viết ↔ văn nói → đọc bài diễn thuyết mẫu rồi tự nói có bấm giờ → trình bày nói. Bài tập tự chấm ở tab Bài tập sách; kiến thức chung ở ', h('a', { href: '#/dien-noi' }, ['🎤 trang Luyện diễn nói']), '.']));
    var toc = h('div', { class: 'gp-toc' });
    [['dn1', '① Nối từ'], ['dn2', '② Nối câu'], ['dn3', '③ Văn viết ↔ văn nói'], ['dn4', '④ Diễn thuyết'], ['dn5', '⑤ Trình bày nói']].forEach(function (x) { toc.appendChild(h('a', { href: 'javascript:void 0', on: { click: function () { document.getElementById(x[0]).scrollIntoView({ behavior: 'smooth' }); } } }, [x[1]])); });
    body.appendChild(toc);
    /* ① nối từ */
    var c1 = h('section', { class: 'card', id: 'dn1' }, [h('h3', null, ['① Nối từ trong bài (' + d.conn.length + ')']), h('p', { class: 'muted' }, ['Các từ nối tìm thấy trong bài khóa (bài ít từ nối thì thêm từ bài diễn thuyết mẫu), xếp theo nhóm. 口 = khẩu ngữ, 书 = văn viết. Bấm 🔊 nghe câu gốc, bấm tên bài để mở bài khóa.'])]);
    Object.keys(DNK.G).forEach(function (cat) {
      var cs = d.conn.filter(function (c) { return c[3] === cat; }); if (!cs.length) return;
      c1.appendChild(h('h5', { class: 'dn-cat c-' + cat }, [DNK.G[cat][0] + ' · ' + DNK.G[cat][1]]));
      cs.forEach(function (c) {
        c1.appendChild(h('div', { class: 'dn-c' }, [h('p', null, [h('b', { class: 'zh' }, [c[0]]), ' ', regTag(c[4]), ' ', h('span', { class: 'muted' }, [c[1] + ' · ' + c[2]])]),
          h('p', { class: 'gp-ex' }, [h('button', { class: 'btn ghost sm', on: { click: function () { speak(spoken(c[5])); } } }, ['🔊']), ' ', h('span', { class: 'zh', html: dnHl(c[5]) }), c[6] ? h('a', { class: 'muted dn-src', href: '#/s/' + sub.id + '/' + c[6] }, [' ↗ ' + (c[7] || '')]) : h('span', { class: 'muted dn-src' }, [' · trong bài mẫu ④'])])]));
      });
    });
    body.appendChild(c1);
    /* ② nối câu */
    var c2 = h('section', { class: 'card', id: 'dn2' }, [h('h3', null, ['② Nối câu thành đoạn']), h('p', { class: 'muted' }, ['Đoạn mẫu trong bài' + (d.paraSrc ? ' (《' + d.paraSrc + '》)' : '') + '. Chữ đậm màu là từ nối; chữ nghiêng gạch dưới là đại từ chỉ (这、此、其、该…) nối câu sau với câu trước. Để ý câu nào mở đoạn (câu chủ đề) và câu nào chốt.'])]);
    var ol = h('ol', { class: 'zh dn-para' });
    d.para.forEach(function (s) { ol.appendChild(h('li', { html: dnHl(s, true) })); });
    c2.appendChild(ol);
    if (d.link) c2.appendChild(h('p', { class: 'gp-s', html: bold(d.link) }));
    c2.appendChild(h('p', { class: 'muted' }, ['Tự luyện: tab Bài tập sách có bài xếp câu thành đoạn và điền từ nối.']));
    body.appendChild(c2);
    /* ③ văn viết ↔ văn nói */
    var c3 = h('section', { class: 'card', id: 'dn3' }, [h('h3', null, ['③ Văn viết ↔ văn nói']), h('p', { class: 'muted' }, ['Cùng một ý, nói thế nào và viết thế nào. Bấm “Che” để tự đổi trong đầu rồi mới xem.'])]);
    var hide = false, tb = h('div', { class: 'dn-reg' });
    function drawReg() {
      tb.innerHTML = '';
      tb.appendChild(h('div', { class: 'dn-rh' }, [h('b', null, ['口语 · khi nói']), h('b', null, ['书面语 · khi viết'])]));
      d.reg.forEach(function (r) {
        var w = h('p', { class: 'zh' + (hide ? ' dn-hide' : '') }, [h('button', { class: 'btn ghost sm', on: { click: function () { speak(r[1]); } } }, ['🔊']), ' ' + r[1]]);
        if (hide) w.addEventListener('click', function () { w.classList.remove('dn-hide'); });
        tb.appendChild(h('div', { class: 'dn-rr' }, [h('p', { class: 'zh' }, [h('button', { class: 'btn ghost sm', on: { click: function () { speak(r[0]); } } }, ['🔊']), ' ' + r[0]]), w, r[2] ? h('p', { class: 'muted dn-rn', html: bold(r[2]) }) : null]));
      });
    }
    drawReg();
    c3.appendChild(h('button', { class: 'btn ghost sm', on: { click: function () { hide = !hide; this.textContent = hide ? '👁 Hiện cột văn viết' : '🙈 Che cột văn viết'; drawReg(); } } }, ['🙈 Che cột văn viết']));
    c3.appendChild(tb); body.appendChild(c3);
    /* ④ diễn thuyết */
    var c4 = h('section', { class: 'card', id: 'dn4' }, [h('h3', null, ['④ Diễn thuyết']), h('p', { class: 'dn-topic' }, [h('b', { class: 'zh' }, ['题目：' + d.t]), h('br'), h('span', { class: 'muted' }, [d.v])])]);
    c4.appendChild(h('div', { class: 'bar' }, [h('button', { class: 'btn ghost', on: { click: function () { speak(t.p.map(spoken).join('')); } } }, ['🔊 Nghe bài mẫu']), h('button', { class: 'btn ghost', on: { click: function () { speechSynthesis.cancel(); } } }, ['⏸']), rateCtl()]));
    var art = h('div', { class: 'dn-model' });
    d.parts.forEach(function (p) { art.appendChild(h('div', { class: 'dn-part' }, [h('span', { class: 'dn-lb' }, [p[0]]), h('p', { class: 'zh', html: dnHl(p[1]) })])); });
    c4.appendChild(art);
    c4.appendChild(h('p', { class: 'muted' }, ['Bài mẫu ' + t.p.join('').replace(/[^\u4e00-\u9fff]/g, '').length + ' chữ, nói khoảng ' + Math.max(1, Math.round(t.p.join('').replace(/[^\u4e00-\u9fff]/g, '').length / 200)) + ' phút. Đọc to theo bài mẫu ở tab 🗣 Nói, rồi tự nói bài của mình bên dưới (giữ khung, thay ví dụ).']));
    c4.appendChild(dnFormulas(biz ? ['biz', 'open', 'turn', 'end'] : ['open', 'view', 'turn', 'end', 'debate']));
    c4.appendChild(h('h5', null, ['🎙 Bài của bạn (' + Math.round((d.sec || 120) / 60) + ' phút)']));
    c4.appendChild(dnRecorder(sub, t, 'dn:' + sub.id + ':' + t.id + ':s', 'Diễn thuyết ' + Math.round((d.sec || 120) / 60) + ' phút, đề: ' + d.t + ' (' + d.v + ')', d.sec || 120));
    body.appendChild(c4);
    /* ⑤ trình bày nói */
    var c5 = h('section', { class: 'card', id: 'dn5' }, [h('h3', null, ['⑤ Trình bày nói']), h('p', { class: 'zh' }, [h('b', null, [d.pres[0]])]), h('p', null, [d.pres[1]])]);
    if (d.pres[2]) { var st = h('ol', { class: 'dn-steps' }); d.pres[2].forEach(function (s) { st.appendChild(h('li', { html: bold(s) })); }); c5.appendChild(st); }
    c5.appendChild(dnFormulas(['pres']));
    c5.appendChild(dnRecorder(sub, t, 'dn:' + sub.id + ':' + t.id + ':p', 'Trình bày nói: ' + d.pres[0] + ' (' + d.pres[1] + ')', 90));
    body.appendChild(c5);
  }
  /* 🎤 trang chung: kiến thức + kho từ nối + mẫu câu + danh sách bài */
  var DN_SUBS = ['ky3', 'ky4', 'hntm', 'dtm', 'tmns'];
  function speechLibrary() {
    crumb.textContent = ' › Luyện diễn nói';
    app.innerHTML = '';
    app.appendChild(h('section', { class: 'hero' }, [h('h1', null, ['🎤 Luyện diễn nói']), h('p', { class: 'muted' }, ['Phần nâng cao của Khẩu ngữ 3, Khẩu ngữ 4 và 3 môn thương mại: nối từ, nối câu, văn viết – văn nói, diễn thuyết, trình bày nói. Đọc kiến thức chung ở đây, rồi vào từng bài để luyện với nội dung của bài đó.'])]));
    var lec = h('details', { class: 'card vi-lec' }, [h('summary', null, ['📘 Kiến thức chung (đọc một lần)'])]);
    DNK.K.forEach(function (p) { lec.appendChild(/^## /.test(p) ? h('h4', null, [p.slice(3)]) : h('p', { html: bold(p) })); });
    app.appendChild(lec);
    var lst = h('section', { class: 'card' }, [h('h3', null, ['Luyện theo bài']), h('p', { class: 'muted' }, ['Đang tải…'])]);
    app.appendChild(lst);
    var kc = h('details', { class: 'card' }, [h('summary', null, ['🔗 Kho từ nối (' + DNK.C.length + ' từ, ' + Object.keys(DNK.G).length + ' nhóm)'])]);
    var inp = h('input', { type: 'search', class: 'sx-in', placeholder: 'Lọc: 虽然, nhưng, kết luận…' }), kout = h('div');
    kc.appendChild(inp); kc.appendChild(kout);
    function drawK() {
      kout.innerHTML = ''; var q = fold(inp.value.trim());
      Object.keys(DNK.G).forEach(function (cat) {
        var g = DNK.G[cat], cs = DNK.C.filter(function (c) { return c[3] === cat && (!q || fold(c.slice(0, 3).join(' ') + ' ' + g.join(' ')).indexOf(q) >= 0); }); if (!cs.length) return;
        kout.appendChild(h('h5', { class: 'dn-cat c-' + cat }, [g[0] + ' · ' + g[1]])); kout.appendChild(h('p', { class: 'muted' }, [g[2]]));
        var dl = h('dl', { class: 'notes' });
        cs.forEach(function (c) { dl.appendChild(h('dt', { class: 'zh' }, [c[0], ' ', regTag(c[4])])); dl.appendChild(h('dd', null, [c[1] + ' · ' + c[2]])); });
        kout.appendChild(dl);
      });
    }
    inp.addEventListener('input', drawK); drawK();
    app.appendChild(kc);
    app.appendChild(dnFormulas(['open', 'view', 'turn', 'end', 'pres', 'debate', 'biz']));
    (function next(i) { if (i < DN_SUBS.length) return loadSubject(DN_SUBS[i], function () { next(i + 1); }); draw(); })(0);
    function draw() {
      lst.innerHTML = ''; lst.appendChild(h('h3', null, ['Luyện theo bài']));
      DN_SUBS.forEach(function (id) {
        var sub = DB[id]; if (!sub) return;
        var rows = []; sub.lessons.forEach(function (l) { l.texts.forEach(function (t) { if (t.dn) rows.push([l, t]); }); });
        if (!rows.length) return;
        var dt = h('details', { class: 'dn-sub' }, [h('summary', null, [h('b', null, [sub.name]), ' ', h('span', { class: 'muted' }, [rows.length + ' bài'])])]);
        rows.forEach(function (r) { var b = bestOf(sub.id, r[1].id); dt.appendChild(h('a', { class: 'trow', href: '#/s/' + sub.id + '/' + r[1].id }, [h('span', { class: 'tag' }, ['B' + r[0].n]), h('span', { class: 'zh tt' }, [r[1].dn.t]), h('span', { class: 'score' + (b && b.pct >= 80 ? ' good' : '') }, [b ? b.pct + '%' : '–'])])); });
        lst.appendChild(dt);
      });
    }
  }

  /* ---------- bài tập sách ---------- */
  function tabBook(sub, l, t, body) {
    if (!t.ex || !t.ex.length) { body.appendChild(h('p', { class: 'card' }, ['Văn bản này không có bài tập trong sách. Hãy sang tab Câu & đoạn hoặc Nâng cao.'])); return; }
    var graders = [];
    if (sub.listen && !t.zh) body.appendChild(listenBar(t));
    t.ex.forEach(function (ex, i) {
      var card = h('section', { class: 'card ex' }, [h('h3', { class: 'zh' }, [(['一', '二', '三', '四', '五', '六', '七', '八'][i] || i + 1) + '、' + (ex.q || '')])]);
      if (ex.audio) card.appendChild(h('button', { class: 'btn ghost sm', on: { click: function () { speak(spoken(ex.audio)); } } }, ['🔊 Nghe phần này']));
      var g = (EX[ex.t] || EX.open)(ex, card, t);
      if (g) graders.push(g);
      body.appendChild(card);
    });
    var out = h('p', { class: 'result' });
    body.appendChild(h('div', { class: 'bar sticky' }, [
      h('button', { class: 'btn', on: { click: function () {
        var ok = 0, tot = 0; graders.forEach(function (g) { var r = g(); ok += r[0]; tot += r[1]; });
        var pct = tot ? Math.round(ok / tot * 100) : 0;
        out.textContent = 'Đúng ' + ok + '/' + tot + ' câu (' + pct + '%). ' + (pct >= 80 ? 'Rất tốt!' : 'Xem lại các câu tô đỏ, đọc lại đoạn văn liên quan rồi làm lại.');
        var b = bestOf(sub.id, t.id); if (!b || pct >= b.pct) store.set('best:' + sub.id + ':' + t.id, { pct: pct, at: Date.now() });
      } } }, ['Chấm bài']),
      h('button', { class: 'btn ghost', on: { click: function () { route(); } } }, ['Làm lại']), out
    ]));
  }
  function mark(el, ok) { el.classList.remove('right', 'wrong'); el.classList.add(ok ? 'right' : 'wrong'); }
  function articleWithBlanks(t, mk, ex) {
    var art = h('div', { class: 'zh reading small' });
    if (ex.text) { ex.text.split('\n').forEach(function (line) { art.appendChild(h('p', { html: paraHtml(line, null, mk) })); }); return art; }
    t.p.forEach(function (p, i) { if (/\{\d+\}/.test(p)) art.appendChild(h('p', { html: '<span class="pn">[' + (i + 1) + ']</span>' + paraHtml(p, null, mk) })); });
    return art;
  }
  var EX = {
    mc: function (ex, card) {
      var rows = [];
      ex.items.forEach(function (it, k) {
        var multi = Array.isArray(it[2]), name = 'q' + Math.random().toString(36).slice(2);
        var box = h('div', { class: 'q' }, [h('p', { class: 'zh' }, [(ex.items.length > 1 ? k + 1 + '. ' : '') + it[0]])]);
        var inputs = it[1].map(function (o, j) {
          var inp = h('input', { type: multi ? 'checkbox' : 'radio', name: name, value: j });
          box.appendChild(h('label', { class: 'opt zh' }, [inp, ' ' + L(j) + '. ' + o])); return inp;
        });
        card.appendChild(box); rows.push([box, inputs, it[2]]);
      });
      return function () {
        var ok = 0;
        rows.forEach(function (r) {
          var sel = r[1].map(function (x, j) { return x.checked ? j : -1; }).filter(function (j) { return j >= 0; });
          var ans = Array.isArray(r[2]) ? r[2] : [r[2]], good = sel.length === ans.length && ans.every(function (a) { return sel.indexOf(a) >= 0; });
          mark(r[0], good); if (good) ok++;
          r[1].forEach(function (x, j) { x.parentNode.classList.toggle('key', ans.indexOf(j) >= 0); });
        });
        return [ok, rows.length];
      };
    },
    tf: function (ex, card) {
      /* đáp án: true (✓), false (✗), 'o' (○ bài không nhắc tới) */
      var tri = ex.items.some(function (it) { return it[1] === 'o'; });
      var rows = ex.items.map(function (it, k) {
        var s = h('select', null, [h('option', { value: '' }, ['?']), h('option', { value: '1' }, ['✓ Đúng']), h('option', { value: '0' }, ['✗ Sai']), tri ? h('option', { value: 'o' }, ['○ Không nhắc tới']) : null]);
        var box = h('div', { class: 'q row' }, [s, h('span', { class: 'zh' }, [' ' + (k + 1) + '. ' + it[0]])]);
        card.appendChild(box); return [box, s, it[1] === 'o' ? 'o' : it[1] ? '1' : '0'];
      });
      return function () { var ok = 0; rows.forEach(function (r) { var g = r[1].value === r[2]; mark(r[0], g); if (g) ok++; else r[1].title = 'Đáp án: ' + { '1': '✓', '0': '✗', o: '○' }[r[2]]; }); return [ok, rows.length]; };
    },
    place: function (ex, card, t) {
      var sels = [];
      card.appendChild(h('ol', { class: 'zh optlist', type: 'A' }, ex.o.map(function (o) { return h('li', null, [o]); })));
      card.appendChild(articleWithBlanks(t, function (n) { return '<select class="bsel" data-n="' + n + '"><option value="">(' + n + ')</option>' + ex.o.map(function (o, j) { return '<option value="' + j + '">' + L(j) + '</option>'; }).join('') + '</select>'; }, ex));
      card.querySelectorAll('.bsel').forEach(function (s) { sels.push(s); s.addEventListener('change', function () { s.title = ex.o[s.value] || ''; }); });
      return function () { var ok = 0; sels.forEach(function (s) { var a = ex.a[s.dataset.n - 1], g = +s.value === a && s.value !== ''; mark(s, g); if (g) ok++; else s.title = 'Đáp án: ' + L(a) + '. ' + ex.o[a]; }); return [ok, sels.length]; };
    },
    cloze: function (ex, card, t) {
      var sels = [];
      card.appendChild(articleWithBlanks(t, function (n) { var it = ex.items[n - 1]; if (!it) return '(' + n + ')'; return '<select class="bsel" data-n="' + n + '"><option value="">(' + n + ')</option>' + it[0].map(function (o, j) { return '<option value="' + j + '">' + esc(o) + '</option>'; }).join('') + '</select>'; }, ex));
      card.querySelectorAll('.bsel').forEach(function (s) { sels.push(s); });
      return function () { var ok = 0; sels.forEach(function (s) { var it = ex.items[s.dataset.n - 1], g = s.value !== '' && +s.value === it[1]; mark(s, g); if (g) ok++; else s.title = 'Đáp án: ' + it[0][it[1]]; }); return [ok, sels.length]; };
    },
    fill: function (ex, card) {
      var rows = ex.items.map(function (it, k) {
        var inp = h('input', { class: 'zh', type: 'text' });
        var box = h('div', { class: 'q' }, [h('p', { class: 'zh' }, [(k + 1) + '. ' + it[0]]), inp, h('span', { class: 'key-show' })]);
        card.appendChild(box); return [box, inp, it[1]];
      });
      return function () { var ok = 0; rows.forEach(function (r) { var g = String(r[2]).split('|').some(function (a) { return han(a) === han(r[1].value); }); mark(r[0], g); if (g) ok++; r[0].querySelector('.key-show').textContent = g ? '' : ' → ' + r[2].replace(/\|/g, ' / '); }); return [ok, rows.length]; };
    },
    match: function (ex, card) {
      var rights = shuffle(ex.items.map(function (x) { return x[1]; }).filter(function (v, i, arr) { return arr.indexOf(v) === i; }));
      var rows = ex.items.map(function (it) {
        var s = h('select', { class: 'zh' }, [h('option', { value: '' }, ['—'])].concat(rights.map(function (r) { return h('option', { value: r }, [r]); })));
        var box = h('div', { class: 'q row' }, [h('span', { class: 'zh' }, [it[0] + ' → ']), s]); card.appendChild(box); return [box, s, it[1]];
      });
      return function () { var ok = 0; rows.forEach(function (r) { var g = r[1].value === r[2]; mark(r[0], g); if (g) ok++; }); return [ok, rows.length]; };
    },
    order: function (ex, card) {
      var rows = ex.items.map(function (segs, k) { var box = h('div', { class: 'q' }, [h('p', null, [(k + 1) + '.'])]); var o = orderWidget(segs, box); card.appendChild(box); return [box, o]; });
      return function () { var ok = 0; rows.forEach(function (r) { var g = r[1](); mark(r[0], g); if (g) ok++; }); return [ok, rows.length]; };
    },
    open: function (ex, card, t) {
      ex.items.forEach(function (it, k) {
        var ta = h('textarea', { class: 'zh', rows: 3, placeholder: 'Trả lời bằng tiếng Trung…' });
        var key = 'open:' + t.id + ':' + k + ':' + it[0].slice(0, 8); ta.value = store.get(key, ''); ta.addEventListener('input', function () { store.set(key, ta.value); });
        var ref = h('p', { class: 'zh ref', hidden: true }, [(it[2] ? 'Câu nghe: ' + it[2] + '\n' : '') + 'Gợi ý: ' + (it[1] || '(tự đối chiếu với đoạn văn)')]);
        var b2 = h('button', { class: 'btn ghost sm' }, ['🤖 Chép lệnh nhờ AI chấm']);
        b2.addEventListener('click', function () { copy(aiPrompt('Trả lời câu hỏi đọc hiểu: ' + it[0], ta.value, t, it[1]), b2); });
        card.appendChild(h('div', { class: 'q' }, [h('p', { class: 'zh' }, [(ex.items.length > 1 ? k + 1 + '. ' : '') + it[0]]), it[2] ? h('button', { class: 'btn ghost sm', on: { click: function () { speak(spoken(it[2])); } } }, ['🔊 Nghe']) : null, ta,
          h('div', { class: 'bar' }, [h('button', { class: 'btn ghost sm', on: { click: function () { ref.hidden = !ref.hidden; } } }, ['Xem gợi ý']), b2]), ref]));
      });
      return null;
    }
  };
  /* chạm các mảnh theo đúng thứ tự; trả về hàm kiểm tra */
  function orderWidget(segs, box, joiner) {
    var pool = h('div', { class: 'pool zh' }), line = h('div', { class: 'line zh' }), picked = [];
    function draw() {
      pool.innerHTML = ''; line.innerHTML = '';
      order.forEach(function (i) { if (picked.indexOf(i) < 0) pool.appendChild(h('button', { class: 'chip', on: { click: function () { picked.push(i); draw(); } } }, [segs[i]])); });
      picked.forEach(function (i, k) { line.appendChild(h('button', { class: 'chip on', on: { click: function () { picked.splice(k, 1); draw(); } } }, [segs[i]])); });
    }
    var order = shuffle(segs.map(function (_, i) { return i; }));
    if (segs.length > 1 && order.every(function (v, i) { return v === i; })) order.reverse();
    box.appendChild(line); box.appendChild(pool); draw();
    return function () { var g = picked.length === segs.length && picked.every(function (v, i) { return segs[v] === segs[i]; }); if (!g) { var k = h('p', { class: 'zh ref' }, ['Đáp án: ' + segs.join(joiner || '')]); box.appendChild(k); } return g; };
  }

  /* ---------- từ vựng ---------- */
  function tabWords(sub, l, t, body) {
    var list = (t.notes || []).map(function (n) { return { w: n[0], py: n[1], vi: n[2], t: t }; });
    if (!list.length) { body.appendChild(h('p', { class: 'card' }, ['Văn bản này chưa có từ chú thích.'])); return; }
    flashcards(sub, list, body);
  }
  function review(sub, ln) {
    crumb.innerHTML = ' › <a href="#/s/' + sub.id + '">' + esc(sub.name) + '</a> › Từ vựng' + (ln ? (sub.read ? ' chương ' : ' bài ') + ln : '');
    app.innerHTML = '';
    var list = allWords(sub, ln ? function (l) { return String(l.n) === ln; } : null);
    var due = ln ? list : dueWords(sub, list);
    app.appendChild(h('h1', null, [ln ? 'Từ vựng ' + (sub.read ? 'chương ' : 'bài ') + ln : 'Ôn từ hôm nay']));
    if (!due.length) { app.appendChild(h('p', { class: 'card' }, ['Hôm nay không còn từ nào cần ôn. 🎉'])); return; }
    var body = h('div'); app.appendChild(body); flashcards(sub, shuffle(due).slice(0, 40), body);
  }
  function flashcards(sub, list, body) {
    var mode = store.get('fcmode', 'zh'), i = 0, wrong = [];
    var sw = h('div', { class: 'bar' }, [['zh', 'Hán → nghĩa'], ['vi', 'Nghĩa → Hán'], ['quiz', 'Trắc nghiệm'], ['ctx', 'Điền vào câu gốc']].map(function (m) {
      return h('button', { class: 'btn ghost sm' + (mode === m[0] ? ' on' : ''), on: { click: function () { store.set('fcmode', m[0]); mode = m[0]; i = 0; sw.querySelectorAll('button').forEach(function (b) { b.classList.remove('on'); }); this.classList.add('on'); show(); } } }, [m[1]]);
    }));
    var stage = h('div', { class: 'card fc' });
    body.appendChild(sw); body.appendChild(stage);
    function ctxSentence(x) { var s = sentences(x.t).filter(function (z) { return z.indexOf(x.w) >= 0; })[0]; return s ? s.replace(x.w, '＿＿') : null; }
    function next(ok) { srsGrade(sub.id, list[i].w, ok); if (!ok) wrong.push(list[i]); i++; show(); }
    function show() {
      stage.innerHTML = '';
      if (i >= list.length) {
        stage.appendChild(h('p', null, ['Xong ' + list.length + ' từ, sai ' + wrong.length + '.']));
        if (wrong.length) stage.appendChild(h('button', { class: 'btn', on: { click: function () { list = wrong; wrong = []; i = 0; show(); } } }, ['Ôn lại các từ sai']));
        return;
      }
      var x = list[i];
      stage.appendChild(h('p', { class: 'muted' }, [(i + 1) + '/' + list.length]));
      if (mode === 'quiz' || mode === 'ctx') {
        var pool = shuffle(list.concat(allWords(sub)).filter(function (y) { return y.w !== x.w; })).slice(0, 3).concat([x]);
        var q = mode === 'ctx' ? ctxSentence(x) : null;
        stage.appendChild(h('p', { class: 'zh big' }, [q || x.vi]));
        if (q) stage.appendChild(h('p', { class: 'muted' }, [x.vi]));
        shuffle(pool).forEach(function (y) {
          stage.appendChild(h('button', { class: 'btn ghost block zh', on: { click: function () { var ok = y.w === x.w; this.classList.add(ok ? 'right' : 'wrong'); speak(x.w); setTimeout(function () { next(ok); }, ok ? 500 : 1300); if (!ok) stage.querySelectorAll('.block').forEach(function (b) { if (b.textContent === x.w) b.classList.add('right'); }); } } }, [y.w]));
        });
        return;
      }
      var front = mode === 'zh' ? h('p', { class: 'zh huge' }, [x.w]) : h('p', { class: 'big' }, [x.vi]);
      var back = h('div', { hidden: true }, [h('p', { class: 'zh huge' }, [x.w]), h('p', null, [x.py]), h('p', null, [x.vi]), (function () { var c = ctxSentence(x); return c ? h('p', { class: 'zh muted' }, [c.replace('＿＿', x.w)]) : null; })()]);
      stage.appendChild(front); stage.appendChild(back);
      var acts = h('div', { class: 'bar' }, [h('button', { class: 'btn', on: { click: function () { back.hidden = false; front.hidden = mode === 'vi' ? false : true; speak(x.w); acts.hidden = true; grade.hidden = false; } } }, ['Lật thẻ'])]);
      var grade = h('div', { class: 'bar', hidden: true }, [h('button', { class: 'btn ghost wrongb', on: { click: function () { next(false); } } }, ['Chưa nhớ']), h('button', { class: 'btn', on: { click: function () { next(true); } } }, ['Nhớ rồi'])]);
      stage.appendChild(acts); stage.appendChild(grade);
    }
    show();
  }

  /* ---------- nghe: chính tả từng câu ---------- */
  function tabListen(sub, l, t, body) {
    var ss = sentences(t), i = 0;
    body.appendChild(h('p', { class: 'tip' }, ['Nghe từng câu (không nhìn chữ), gõ lại bằng bàn phím tiếng Trung rồi kiểm tra. Chữ bạn bỏ sót hoặc viết sai sẽ được tô đỏ.']));
    body.appendChild(h('div', { class: 'bar' }, ['Tốc độ đọc ', rateCtl()]));
    var stage = h('div', { class: 'card' }); body.appendChild(stage);
    var total = 0, got = 0;
    function show() {
      stage.innerHTML = '';
      if (i >= ss.length) { stage.appendChild(h('p', null, ['Xong! Độ chính xác: ' + (total ? Math.round(got / total * 100) : 0) + '%'])); return; }
      var s = ss[i], ta = h('textarea', { class: 'zh', rows: 2, placeholder: 'Gõ câu vừa nghe…' }), res = h('p', { class: 'zh reading small' });
      stage.appendChild(h('p', { class: 'muted' }, ['Câu ' + (i + 1) + '/' + ss.length]));
      stage.appendChild(h('div', { class: 'bar' }, [h('button', { class: 'btn', on: { click: function () { speak(s); } } }, ['🔊 Nghe']), h('button', { class: 'btn ghost', on: { click: function () { speak(s, Math.min(0.6, store.get('rate', 0.9))); } } }, ['🐢 Chậm'])]));
      stage.appendChild(ta); stage.appendChild(res);
      var chk = h('button', { class: 'btn', on: { click: function () {
        var ref = han(s), sc = lcs(ref, han(ta.value)); total += ref.length; got += sc;
        res.innerHTML = Math.round(sc / ref.length * 100) + '% · ' + diffHtml(s, ta.value); chk.hidden = true; nx.hidden = false;
      } } }, ['Kiểm tra']);
      var nx = h('button', { class: 'btn', hidden: true, on: { click: function () { i++; show(); } } }, ['Câu tiếp ›']);
      stage.appendChild(h('div', { class: 'bar' }, [chk, nx, h('button', { class: 'btn ghost', on: { click: function () { i++; show(); } } }, ['Bỏ qua'])]));
      speak(s);
    }
    show();
  }

  /* ---------- nói: đọc to từng câu, máy nhận giọng và so với câu gốc ---------- */
  function tabSpeak(sub, l, t, body) {
    var ss = sentences(t);
    body.appendChild(h('p', { class: 'tip' }, ['Nghe mẫu rồi bấm 🎙 đọc lại (Chrome/Edge). App so chữ máy nghe được với câu gốc. Phần cuối có bài nói tự do theo nội dung bài.']));
    ss.forEach(function (s, k) {
      var res = h('p', { class: 'zh small' }), best = store.get('say:' + t.id + ':' + k, null);
      var row = h('div', { class: 'card say' }, [h('p', { class: 'zh' }, [s]), h('div', { class: 'bar' }, [
        h('button', { class: 'btn ghost sm', on: { click: function () { speak(s); } } }, ['🔊']),
        h('button', { class: 'btn sm', on: { click: function () {
          var b = this; b.textContent = '… đang nghe'; res.textContent = '';
          listen(function (txt) { b.textContent = '🎙 Đọc'; var sc = Math.round(lcs(han(s), han(txt)) / han(s).length * 100); res.innerHTML = sc + '% · máy nghe: ' + esc(txt) + '<br>' + diffHtml(s, txt); store.set('say:' + t.id + ':' + k, sc); mark(row, sc >= 85); },
            function (msg) { b.textContent = '🎙 Đọc'; res.textContent = msg; });
        } } }, ['🎙 Đọc']), best != null ? h('span', { class: 'muted' }, ['lần trước ' + best + '%']) : null]), res]);
      body.appendChild(row);
    });
    var topics = (t.adv && t.adv.s) || [['Tóm tắt miệng', 'Dùng 4–5 câu nói lại nội dung chính của 《' + t.title + '》.'], ['Nêu quan điểm', 'Bạn đồng ý với quan điểm của tác giả không? Nói khoảng 1 phút, dùng ít nhất 3 từ trong bài.']];
    topics.forEach(function (tp) {
      var res = h('p', { class: 'zh small' }), b2 = h('button', { class: 'btn ghost sm' }, ['🤖 Chép lệnh nhờ AI sửa']), said = '';
      b2.addEventListener('click', function () { copy(aiPrompt('Bài nói (đã chuyển thành chữ): ' + tp[1], said, t), b2); });
      body.appendChild(h('div', { class: 'card' }, [h('h3', null, ['Nói tự do: ' + tp[0]]), h('p', null, [tp[1]]), h('div', { class: 'bar' }, [h('button', { class: 'btn sm', on: { click: function () {
        var b = this; b.textContent = '… đang nghe';
        listen(function (txt) { b.textContent = '🎙 Nói tiếp'; said += txt + '。'; res.textContent = said; }, function (m) { b.textContent = '🎙 Nói'; res.textContent = m; });
      } } }, ['🎙 Nói']), b2]), res]));
    });
  }

  /* ---------- câu & đoạn: ghép vế câu, xếp đoạn, điền từ ---------- */
  function tabSentence(sub, l, t, body) {
    var ss = sentences(t).filter(function (s) { return s.split(/[，、：；]/).length >= 3; });
    var c1 = h('section', { class: 'card' }, [h('h3', null, ['1. Ghép vế câu']), h('p', { class: 'muted' }, ['Chạm các vế theo đúng thứ tự để khôi phục câu trong bài. Chú ý từ nối (因为…所以, 虽然…但是, 不仅…而且…).'])]);
    var checks = [];
    shuffle(ss).slice(0, 5).forEach(function (s) {
      var segs = s.match(/[^，、：；]+[，、：；]?/g); var box = h('div', { class: 'q' }); c1.appendChild(box); checks.push([box, orderWidget(segs, box)]);
    });
    c1.appendChild(h('button', { class: 'btn', on: { click: function () { checks.forEach(function (c) { mark(c[0], c[1]()); }); } } }, ['Kiểm tra']));
    body.appendChild(c1);
    if (!t.zh && t.p.length >= 3 && t.p.length <= 9) {
      var c2 = h('section', { class: 'card' }, [h('h3', null, ['2. Sắp xếp đoạn văn']), h('p', { class: 'muted' }, ['Mỗi mảnh là câu mở đầu của một đoạn. Xếp lại cho đúng mạch bài.'])]);
      var heads = t.p.map(function (p) { var s = plain(p).match(/^[^。！？]+[。！？]?/); return (s ? s[0] : plain(p)).slice(0, 60); });
      var box = h('div', { class: 'q stack' }); c2.appendChild(box); var o = orderWidget(heads, box, ' / ');
      c2.appendChild(h('button', { class: 'btn', on: { click: function () { mark(box, o()); } } }, ['Kiểm tra']));
      body.appendChild(c2);
    }
    var ws = (t.notes || []).concat((t.adv && t.adv.v) || []).filter(function (n) { return plain(t.p.join('')).indexOf(n[0]) >= 0; });
    if (ws.length >= 3) {
      var c3 = h('section', { class: 'card' }, [h('h3', null, ['3. Điền từ vào câu gốc']), h('p', { class: 'muted' }, ['Từ cho sẵn: ']), h('p', { class: 'zh chips' }, shuffle(ws).map(function (n) { return h('span', { class: 'chip' }, [n[0]]); }))]);
      var rows = [];
      ws.forEach(function (n) {
        var s = sentences(t).filter(function (z) { return z.indexOf(n[0]) >= 0; })[0]; if (!s) return;
        var inp = h('input', { class: 'zh short' }); var parts = s.split(n[0]);
        var row = h('p', { class: 'zh q' }, [parts[0], inp, parts.slice(1).join(n[0])]); c3.appendChild(row); rows.push([row, inp, n[0]]);
      });
      c3.appendChild(h('button', { class: 'btn', on: { click: function () { rows.forEach(function (r) { var g = han(r[1].value) === r[2]; mark(r[0], g); if (!g) r[1].placeholder = r[2]; }); } } }, ['Kiểm tra']));
      body.appendChild(c3);
    }
  }

  /* ---------- nâng cao: cấu trúc, phân tích câu ---------- */
  function tabAdvanced(sub, l, t, body) {
    var a = t.adv || {};
    if (a.g && a.g.length) {
      var c = h('section', { class: 'card' }, [h('h3', null, ['Cấu trúc & từ nối quan trọng'])]);
      a.g.forEach(function (g) {
        var inp = h('textarea', { class: 'zh', rows: 2, placeholder: 'Đặt 1 câu của bạn với cấu trúc này…' }), key = 'mk:' + t.id + ':' + g[0];
        inp.value = store.get(key, ''); inp.addEventListener('input', function () { store.set(key, inp.value); });
        var b = h('button', { class: 'btn ghost sm' }, ['🤖 Chép lệnh nhờ AI sửa câu']); b.addEventListener('click', function () { copy(aiPrompt('Đặt câu với cấu trúc 「' + g[0] + '」 (' + g[1] + ')', inp.value, t), b); });
        c.appendChild(h('div', { class: 'q' }, [h('p', { class: 'zh' }, [h('b', null, [g[0]])]), h('p', null, [g[1]]), g[2] ? h('p', { class: 'zh muted' }, ['例：' + g[2]]) : null, inp, b]));
      });
      body.appendChild(c);
    }
    if (a.an && a.an.length) {
      var c2 = h('section', { class: 'card' }, [h('h3', null, ['Phân tích câu dài']), h('p', { class: 'muted' }, ['Tự tìm chủ ngữ, vị ngữ, tân ngữ và các thành phần phụ (定语, 状语, 补语) trước, rồi mới mở đáp án.'])]);
      a.an.forEach(function (x) {
        var ans = h('div', { hidden: true }, [h('p', { class: 'zh an' , html: esc(x[1]).replace(/【(.+?)】/g, '<b>【$1】</b>') }), x[2] ? h('p', null, [x[2]]) : null]);
        c2.appendChild(h('div', { class: 'q' }, [h('p', { class: 'zh' }, [x[0]]), h('button', { class: 'btn ghost sm', on: { click: function () { ans.hidden = !ans.hidden; } } }, ['Xem phân tích']), ans]));
      });
      body.appendChild(c2);
    }
    if (a.v && a.v.length) {
      var c3 = h('section', { class: 'card' }, [h('h3', null, ['Từ vựng mở rộng (ngoài chú thích sách)'])]), dl = h('dl', { class: 'notes' });
      a.v.forEach(function (n) { dl.appendChild(h('dt', { class: 'zh' }, [n[0]])); dl.appendChild(h('dd', null, [n[1] + ' · ' + n[2]])); });
      c3.appendChild(dl); body.appendChild(c3);
    }
    if (!a.g && !a.an && !a.v) body.appendChild(h('p', { class: 'card' }, ['Phần nâng cao cho văn bản này đang được bổ sung.']));
  }

  /* ---------- viết: đề, đếm chữ, tự lưu, chép lệnh nhờ AI chấm ---------- */
  function tabWrite(sub, l, t, body) {
    var tasks = ((t.adv && t.adv.w) || []).concat([
      ['Tóm tắt', 'Tóm tắt 《' + t.title + '》 trong khoảng 150 chữ, giữ đủ các ý chính, dùng văn viết (书面语).'],
      ['Sửa đoạn văn', 'Dán một đoạn bạn đã viết (bài tập trên lớp hoặc phần tóm tắt ở trên) để AI sửa lỗi và nâng cấp cách diễn đạt.'],
      ['Mô phỏng giao tiếp', 'Viết một đoạn hội thoại 8–10 lượt lời giữa hai người bàn về chủ đề của bài, dùng ít nhất 5 từ trong phần chú thích.']
    ]);
    body.appendChild(h('p', { class: 'tip' }, ['Bài viết tự lưu trong máy. Viết xong bấm "Chép lệnh nhờ AI chấm" rồi dán vào Claude: AI chỉ dùng lúc này nên rất tiết kiệm.']));
    tasks.forEach(function (tk) {
      var key = 'w:' + sub.id + ':' + t.id + ':' + tk[0], ta = h('textarea', { class: 'zh', rows: 7 }), cnt = h('span', { class: 'muted' });
      ta.value = store.get(key, ''); function upd() { cnt.textContent = ta.value.replace(/[^\u4e00-\u9fff]/g, '').length + ' chữ'; }
      ta.addEventListener('input', function () { store.set(key, ta.value); upd(); }); upd();
      var b = h('button', { class: 'btn' }, ['🤖 Chép lệnh nhờ AI chấm']); b.addEventListener('click', function () { copy(aiPrompt(tk[0] + ': ' + tk[1], ta.value, t), b); });
      body.appendChild(h('section', { class: 'card' }, [h('h3', null, [tk[0]]), h('p', null, [tk[1]]), ta, h('div', { class: 'bar' }, [b, cnt])]));
    });
  }
  function aiPrompt(task, answer, t, ref) {
    return 'Bạn là giáo viên tiếng Trung, chấm bài cho sinh viên ngành ngôn ngữ Trung trình độ cao cấp. Trả lời bằng tiếng Việt, ngắn gọn.\n' +
      '1) Chấm điểm /10. 2) Liệt kê lỗi (từ, ngữ pháp, diễn đạt, logic), mỗi lỗi: câu sai → câu sửa → lý do. 3) Viết lại bản hoàn chỉnh ở mức cao cấp, ưu tiên văn viết (书面语). 4) Gợi ý 3 từ/cấu trúc nâng cao nên dùng.\n\n' +
      'Bài đọc liên quan: 《' + t.title + '》\nĐề: ' + task + '\n' + (ref ? 'Gợi ý đáp án: ' + ref + '\n' : '') + '\nBài làm:\n' + (answer || '(chưa viết)');
  }

  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(function () {});
  route();
})();
