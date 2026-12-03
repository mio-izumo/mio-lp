// 受け取りページの数字を見る画面：/kanri?k=<合言葉>&r=<today|yday|7d|all>（合言葉は Pages の秘密 KANRI_KEY）
// 11/24 ウルトラ作り直し（指示書＝../指示書_数字のページ.md）。index.html と log.js は触らない。
// 投稿1本＝1行。d＝投稿の日（index.html の POSTS の from）・t＝フィード／リール・w＝合言葉→合言葉。新しい投稿を出したら1行足す（制作）
const LABEL = {
  '1125f': { d: '2026-11-25', t: 'フィード', w: '結ぶ→結びます' },
  '1125r': { d: '2026-11-25', t: 'リール', w: '断ち切る→断ち切ります' },
  '1126f': { d: '2026-11-26', t: 'フィード', w: 'くぐる→くぐります' },
  '1126r': { d: '2026-11-26', t: 'リール', w: 'つなぐ→つなぎます' },
  '1127f': { d: '2026-11-27', t: 'フィード', w: '迎える→迎えます' },
  '1129f': { d: '2026-11-29', t: 'フィード', w: '整えます（コメント→リンク）' },
  '1130f': { d: '2026-11-30', t: 'フィード', w: '授かります（12/1の守り・コメント→リンク）' },
  '1130r': { d: '2026-11-30', t: 'リール', w: '聞き取る（守られる五つの誕生日）' },
  '1129r': { d: '2026-11-29', t: 'リール', w: '託す（守られている人の現象三選）' },
  '1127r': { d: '2026-11-27', t: 'リール', w: '約束→約束します' },
  '1204f': { d: '2026-12-04', t: 'フィード', w: 'まねく（唱え方の回収・コメント→リンク）' },
  '1205f': { d: '2026-12-05', t: 'フィード', w: '満たす（炎上覚悟×星座6×12/8・コメント→リンク）' },
  shiru: { d: '', t: '共通', w: '知る→知ります（言葉が合わない人）' },
  other: { d: '', t: 'ほか', w: '合わない言葉' },
};
const lab = (k) => { const x = LABEL[k]; return x && typeof x === 'object' ? x : { d: '', t: '', w: x || k || '（不明）' }; };

// 物差し＝澪のDMの自動返信の実績（11/11〜11/20の10回・④→⑤は11/10〜16）
const STEPS = [
  { n: '①', name: '開いた', sub: 'リンクを押してページを開いた' },
  { n: '②', name: '1つ目を送った', sub: '投稿の言葉を打った', bench: null, fix: '最初のあいさつと入力欄の分かりやすさ' },
  { n: '③', name: 'ボタンが出た', sub: '11/28〜は1つ目を送るとすぐ出る（前は2つ目を打った人だけ）', bench: null, fix: '1通目の文（損・期限・自分事）' },
  { n: '④', name: 'LINEを押した', sub: '1通目を読んでボタンを押した（11/27までは2通目）', bench: null, fix: '2通目の文とボタンの見せ方' },
];
const MIN_N = 30;
const RANGES = [['today', '今日'], ['yday', '昨日'], ['7d', '直近7日'], ['all', '全部']];

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pc = (a, b) => (b ? Math.round((a / b) * 100) : null);
const pcs = (a, b) => (b ? pc(a, b) + '%' : '—');
const jst = (ms) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const k = url.searchParams.get('k') || '';
  if (!env.KANRI_KEY || k !== env.KANRI_KEY) return new Response('Not found', { status: 404 });
  const r = RANGES.some((x) => x[0] === url.searchParams.get('r')) ? url.searchParams.get('r') : '7d';

  const now = Date.now();
  const today = jst(now);
  const yday = jst(now - 864e5);
  const from = { today, yday, '7d': jst(now - 6 * 864e5), all: '0000-00-00' }[r];
  const to = r === 'yday' ? yday : today;

  const q = (sql, ...a) => env.DB.prepare(sql).bind(...a).all().then((x) => x.results);
  const CNT = `COUNT(DISTINCT CASE WHEN ev='open' THEN vid END) o,
      COUNT(DISTINCT CASE WHEN ev='send' THEN vid END) s,
      COUNT(DISTINCT CASE WHEN ev='reply' THEN vid END) r,
      COUNT(DISTINCT CASE WHEN ev='line' THEN vid END) l`;
  const [totRows, posts, daysRaw] = await Promise.all([
    q(`SELECT ${CNT}, COUNT(DISTINCT CASE WHEN ev='open' AND ig=1 THEN vid END) oi FROM ev WHERE d BETWEEN ? AND ?`, from, to),
    q(`SELECT k, ${CNT}, MIN(d) d0 FROM ev WHERE d BETWEEN ? AND ? AND ev IN ('send','reply','line') GROUP BY k ORDER BY d0 DESC`, from, to),
    q(`SELECT d, ${CNT} FROM ev WHERE d >= ? GROUP BY d`, jst(now - 13 * 864e5)),
  ]);
  const t = totRows[0] || { o: 0, s: 0, r: 0, l: 0, oi: 0 };
  const vals = [t.o, t.s, t.r, t.l];

  // 段ごとの率と物差しの比べ
  const stages = STEPS.map((st, i) => {
    const v = vals[i];
    const prev = i ? vals[i - 1] : null;
    const rate = i ? (prev ? v / prev : null) : null;
    const enough = i ? prev >= MIN_N : true;
    let tone = 'mid';
    if (st.bench != null && rate != null && enough) tone = rate >= st.bench ? 'up' : 'down';
    return { ...st, v, prev, rate, enough, tone };
  });

  // 結論の1行：物差しとの差がいちばん大きい（下回っている）段。数が足りなければ判断しない
  const judged = stages.filter((s) => s.bench != null && s.enough && s.rate != null);
  let head, headSub, headTone, kicker = '';
  if (!judged.length) {
    const need = Math.max(0, MIN_N - t.s);
    head = 'まだ数が少ないので判断しません';
    headSub = `②1つ目を送った人が30人になったら出します（あと${need}人）`;
    headTone = 'mid';
  } else {
    const w = judged.slice().sort((a, b) => a.rate / a.bench - b.rate / b.bench)[0];
    if (w.rate >= w.bench) {
      head = '全部の段が物差しを上回っています';
      headSub = 'いまは直さず、開く人（①）を増やす方へ';
      headTone = 'up';
    } else {
      head = `${w.n} ${w.name}`;
      kicker = 'いちばん落ちている段';
      headSub = `${Math.round(w.rate * 100)}%（物差し${Math.round(w.bench * 100)}%）→ 直すのは${w.fix}`;
      headTone = 'down';
    }
  }

  // 漏斗の横棒
  const max = Math.max(t.o, 1);
  const funnel = stages.map((s) => {
    const wpct = Math.max(s.v ? (s.v / max) * 100 : 0, s.v ? 2 : 0);
    const rateTxt = s.rate == null ? '' : `${Math.round(s.rate * 100)}%`;
    const bench = s.bench != null ? `物差し${Math.round(s.bench * 100)}%` : s.n === '①' ? '' : '物差しなし';
    const note = s.n !== '①' && !s.enough && s.bench != null ? `<span class="few">数が少ない</span>` : '';
    return `<li class="st ${s.tone}">
      <div class="st-top"><span class="st-n">${s.n}</span><span class="st-name">${s.name}</span><span class="st-v">${s.v}<em>人</em></span></div>
      <div class="bar"><i style="width:${wpct.toFixed(1)}%"></i></div>
      <div class="st-bot"><span>${s.sub}</span><span class="st-r">${rateTxt ? `<b>${rateTxt}</b>` : ''}${bench ? `<small>${bench}</small>` : ''}${note}</span></div>
    </li>`;
  }).join('');

  // 投稿ごと（自動返信ツールの一覧と同じ形：投稿1本＝1行・新しい順。期間内に誰も来ていない投稿も0で出す）
  const pm = Object.fromEntries(posts.map((p) => [p.k, p]));
  const keys = [...new Set([...Object.keys(LABEL).filter((x) => x !== 'other'), ...posts.map((p) => p.k)])];
  if (pm.other) keys.push('other');
  const plist = [...new Set(keys)].map((key) => ({ k: key, s: 0, r: 0, l: 0, ...(pm[key] || {}), ...lab(key) }))
    .sort((a, b) => (a.k === 'other') - (b.k === 'other') || (b.d || '').localeCompare(a.d || '') || (a.t === 'フィード' ? -1 : 1));
  const best = plist.filter((p) => p.l > 0).sort((a, b) => b.l - a.l || b.l / b.s - a.l / a.s)[0];
  const rc = (a, b, bench) => { if (!b) return '<td class="r">—</td>'; const v = a / b; const tone = bench != null && b >= MIN_N ? (v >= bench ? ' up' : ' down') : ''; return `<td class="r${tone}">${Math.round(v * 100)}%</td>`; };
  const postRows = plist.map((p) => `<tr${best && best.k === p.k ? ' class="best"' : ''}>
      <td class="pn"><span class="pd">${p.d ? md(p.d) : ''}</span>${p.t ? `<span class="pt ${p.t === 'リール' ? 'reel' : ''}">${esc(p.t)}</span>` : ''}${best && best.k === p.k ? '<span class="tag">いちばん</span>' : ''}<span class="pw">${esc(p.w)}</span></td>
      <td>${p.s}</td><td>${p.r}</td>${rc(p.r, p.s, 0.24)}<td>${p.l}</td>${rc(p.l, p.r, 0.74)}</tr>`).join('');

  // 日ごと（直近14日・空の日は0）
  const byD = Object.fromEntries(daysRaw.map((x) => [x.d, x]));
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const d = jst(now - i * 864e5);
    days.push({ d, o: 0, s: 0, r: 0, l: 0, ...(byD[d] || {}) });
  }
  const chart = dayChart(days);
  const dayRows = days.slice().reverse().filter((x) => x.o || x.s || x.l).map((x) =>
    `<tr><td>${md(x.d)}</td><td>${x.o}</td><td>${x.l}</td><td>${pcs(x.l, x.o)}</td></tr>`).join('');

  const tabs = RANGES.map(([id, nm]) => `<a href="?k=${encodeURIComponent(k)}&r=${id}"${id === r ? ' aria-current="page"' : ''}>${nm}</a>`).join('');
  const rangeTxt = r === 'all' ? '記録の始まりから' : from === to ? md(from) : `${md(from)}〜${md(to)}`;

  const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><title>澪 受け取りの数字</title>
<style>
:root{--bg:#f6f4ef;--card:#fff;--ink:#1b1a17;--sub:#6f6a60;--faint:#ebe7df;--acc:#8a6a1f;--up:#1f7a4d;--upbg:#e6f3ec;--down:#c23b2e;--downbg:#fbeae7;--mid:#9a958b}
@media (prefers-color-scheme:dark){:root{--bg:#141311;--card:#1e1c19;--ink:#f1ece2;--sub:#a59f93;--faint:#2c2925;--acc:#d9b45a;--up:#4fbf86;--upbg:#183026;--down:#f0776a;--downbg:#3a1f1b;--mid:#7d786f}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font-family:-apple-system,"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP",sans-serif;font-size:1rem;line-height:1.55;font-feature-settings:"palt"}
main{max-width:640px;margin:0 auto;padding:max(14px,env(safe-area-inset-top)) 16px 48px}
b,.num,.st-v,td{font-variant-numeric:tabular-nums}
header{display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:10px}
h1{font-size:1rem;font-weight:600;margin:0;letter-spacing:.02em}header span{color:var(--sub);font-size:.8rem}
nav{display:flex;background:var(--faint);border-radius:10px;padding:3px;margin-bottom:12px}
nav a{flex:1;text-align:center;padding:.45em 0;border-radius:8px;color:var(--sub);text-decoration:none;font-size:.88rem;font-weight:500}
nav a[aria-current]{background:var(--card);color:var(--ink);font-weight:700;box-shadow:0 1px 2px rgba(0,0,0,.08)}
.head{border-radius:14px;padding:14px 16px;margin-bottom:12px;background:var(--card)}
.head.down{background:var(--downbg)}.head.up{background:var(--upbg)}
.head p{margin:0}.head .h1{font-size:1.15rem;font-weight:700;line-height:1.4}
.head.down .h1{color:var(--down)}.head.up .h1{color:var(--up)}
.head .h0{font-size:.78rem;color:var(--sub);font-weight:600;margin-bottom:1px}.head .h2{font-size:.88rem;color:var(--sub);margin-top:3px}
.card{background:var(--card);border-radius:14px;padding:6px 16px;box-shadow:0 1px 2px rgba(0,0,0,.04)}
ol.funnel{list-style:none;margin:0;padding:0}
.st{padding:10px 0}.st+.st{border-top:1px solid var(--faint)}
.st-top{display:flex;align-items:baseline;gap:6px}
.st-n{color:var(--sub);font-size:.9rem;width:1.2em}.st-name{font-weight:600;flex:1;min-width:0}
.st-v{font-size:1.6rem;font-weight:700;letter-spacing:-.01em;line-height:1.1}.st-v em{font-style:normal;font-size:.8rem;font-weight:500;color:var(--sub);margin-left:2px}
.bar{height:8px;background:var(--faint);border-radius:4px;margin:6px 0 5px;overflow:hidden}
.bar i{display:block;height:100%;border-radius:4px;background:var(--mid)}
.st.up .bar i{background:var(--up)}.st.down .bar i{background:var(--down)}
.st:first-child .bar i{background:var(--ink);opacity:.75}
.st-bot{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:.78rem;color:var(--sub)}
.st-r{display:flex;gap:6px;align-items:baseline;flex-wrap:wrap}
.st-r b{font-size:1rem;color:var(--ink)}.st.up .st-r b{color:var(--up)}.st.down .st-r b{color:var(--down)}
.few{color:var(--sub);border:1px solid var(--faint);border-radius:6px;padding:0 5px}
.st5{padding:10px 0;border-top:1px dashed var(--faint);font-size:.82rem;color:var(--sub)}
.st5 b{color:var(--ink)}
h2{font-size:.95rem;margin:26px 2px 8px;font-weight:700}h2 small{font-weight:400;color:var(--sub);font-size:.78rem;margin-left:6px}
.ptab{padding:4px 12px 10px}.scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}
.pt-t{margin:0;min-width:330px}.pt-t th{padding:8px 4px 6px;white-space:nowrap}.pt-t td{padding:10px 4px;vertical-align:middle;font-size:.95rem;white-space:nowrap}
.pt-t td:not(.pn){font-weight:600}.pt-t td.r{font-weight:500;color:var(--sub);font-size:.85rem}.pt-t td.r.up{color:var(--up);font-weight:700}.pt-t td.r.down{color:var(--down);font-weight:700}
.pt-t td.pn{white-space:normal;line-height:1.35;padding-right:8px}
.pd{font-weight:700;margin-right:5px;font-variant-numeric:tabular-nums}
.pt{display:inline-block;font-size:.68rem;border:1px solid var(--faint);color:var(--sub);border-radius:5px;padding:0 5px;margin-right:4px;vertical-align:1px}.pt.reel{border-color:var(--acc);color:var(--acc)}
.pw{display:block;font-size:.8rem;color:var(--sub)}
.pt-t tr.best td{background:color-mix(in srgb,var(--acc) 9%,transparent)}
.tag{display:inline-block;background:var(--acc);color:var(--card);font-size:.66rem;border-radius:5px;padding:0 5px;vertical-align:1px}
.pnote{font-size:.72rem;color:var(--sub);margin:4px 2px 0}
.empty{color:var(--sub);font-size:.88rem;padding:14px 0}
svg{display:block;width:100%;height:auto}
.legend{display:flex;gap:14px;font-size:.75rem;color:var(--sub);padding:8px 0 4px;flex-wrap:wrap}
.legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px;vertical-align:-1px}
table{width:100%;border-collapse:collapse;font-size:.85rem;margin:6px 0 8px}
th{font-weight:500;color:var(--sub);font-size:.75rem;text-align:right;padding:4px 0}td{text-align:right;padding:5px 0;border-top:1px solid var(--faint)}
th:first-child,td:first-child{text-align:left}
.note{color:var(--sub);font-size:.75rem;margin-top:26px;padding-left:1.1em}.note li{margin-bottom:3px}
</style></head><body><main>
<header><h1>澪 受け取りページの数字</h1><span>${esc(rangeTxt)}・日本時間</span></header>
<nav>${tabs}</nav>
<section class="head ${headTone}">${kicker ? `<p class="h0">${kicker}</p>` : ''}<p class="h1">${esc(head)}</p><p class="h2">${esc(headSub)}</p></section>
<section class="card"><ol class="funnel">${funnel}</ol>
<div class="st5">⑤友だち追加はページでは取れません。<b>LINEの管理画面の「lin.ee/tlTM2Vw」の経路</b>で見ます（物差し＝④の42%）。④が${t.l}人なら、目安は${Math.round(t.l * 0.42)}人。</div></section>

<h2>投稿ごと<small>送った言葉で分ける・${esc(rangeTxt)}</small></h2>
<section class="card ptab"><div class="scroll"><table class="pt-t"><tr><th>投稿</th><th>1回目</th><th>2回目</th><th>2回目%</th><th>LINE</th><th>LINE%</th></tr>${postRows}</table></div>
<p class="pnote">新しい投稿が上。2回目%＝1回目から進んだ率（物差し24%）・LINE%＝2回目から進んだ率（物差し74%）。30人を超えたら緑／赤。</p></section>

<h2>日ごと<small>直近14日</small></h2>
<section class="card">${chart}
${dayRows ? `<table><tr><th>日</th><th>①開いた</th><th>④LINE</th><th>④÷①</th></tr>${dayRows}</table>` : '<p class="empty">まだ記録がありません</p>'}</section>

<ul class="note">
<li>人数は端末ごとに1人（同じ人が何回開いても1人）。</li>
<li>①開いた人は、どの投稿から来たか分かりません（②で送った言葉から分かります）。</li>
<li>インスタの中のブラウザでは、開いた人が少し多めに出ることがあります（この期間のインスタ内：${t.oi}人）。</li>
<li>物差し＝澪のDMの自動返信の実績（11/11〜11/20）。上回れば緑、下回れば赤。30人に届かない段は色を付けません。</li>
</ul>
</main></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

// 日ごとの棒（①開いた＝薄い棒・④LINE＝濃い棒）。外の部品は使わずSVG
function dayChart(days) {
  const W = 340, H = 130, padL = 4, padB = 18, padT = 14;
  const max = Math.max(1, ...days.map((d) => d.o));
  const n = days.length, slot = (W - padL * 2) / n, bw = Math.min(14, slot * 0.6);
  const y = (v) => H - padB - ((H - padB - padT) * v) / max;
  let g = `<line x1="${padL}" x2="${W - padL}" y1="${H - padB}" y2="${H - padB}" stroke="var(--faint)"/>`;
  g += `<text x="${padL}" y="10" font-size="9" fill="var(--sub)">最大 ${max}人</text>`;
  days.forEach((d, i) => {
    const cx = padL + slot * i + slot / 2;
    if (d.o) g += `<rect x="${(cx - bw / 2).toFixed(1)}" y="${y(d.o).toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - padB - y(d.o)).toFixed(1)}" rx="2" fill="var(--mid)" opacity=".35"/>`;
    if (d.l) g += `<rect x="${(cx - bw / 2).toFixed(1)}" y="${y(d.l).toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - padB - y(d.l)).toFixed(1)}" rx="2" fill="var(--acc)"/>`;
    if (i % 2 === 1 || i === n - 1) g += `<text x="${cx.toFixed(1)}" y="${H - 5}" font-size="9" text-anchor="middle" fill="var(--sub)">${md(d.d)}</text>`;
  });
  return `<div class="legend"><span><i style="background:var(--mid);opacity:.35"></i>①開いた</span><span><i style="background:var(--acc)"></i>④LINEを押した</span></div>
<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="日ごとの開いた人とLINEを押した人">${g}</svg>`;
}
