import { SB_URL, SB_KEY, PKG_STEPS, VID_STEPS, OUT_STEPS, STATUS, CAT, KR_HOLIDAYS, JOIN_DATE } from './constants';
import { getAccessToken, signOut } from './auth';

export async function api(path, opts = {}) {
  const token = await getAccessToken();
  if (!token) {
    signOut();
    window.location.reload();
    throw new Error('로그인이 필요합니다.');
  }
  const headers = {
    apikey: SB_KEY,
    Authorization: 'Bearer ' + token,
    'Content-Type': 'application/json',
    ...(opts.headers || {}),
  };
  const fo = { method: opts.method || 'GET', headers };
  if (opts.body) fo.body = opts.body;
  const res = await fetch(SB_URL + '/rest/v1/' + path, fo);
  if (res.status === 401) {
    signOut();
    window.location.reload();
    throw new Error('로그인이 만료되었습니다.');
  }
  if (!res.ok) throw new Error(await res.text());
  const t = await res.text();
  return t ? JSON.parse(t) : null;
}

export function getSteps(cat) {
  if (cat === 'pkg') return [...PKG_STEPS];
  if (cat === 'video') return [...VID_STEPS];
  if (cat === 'outsource') return [...OUT_STEPS];
  return [];
}

export function isCustomCat(cat) {
  return cat === 'inhouse' || cat === 'posm' || cat === 'project' || cat === 'general';
}

export function pct(task) {
  if (task.ttype === 'edit') return task.ecnt > 0 ? 100 : 0;
  if (isCustomCat(task.cat)) {
    const items = task.steps.filter(x => x && typeof x === 'object');
    if (!items.length) return 0;
    return Math.round((items.filter(x => x.done).length / items.length) * 100);
  }
  const steps = getSteps(task.cat);
  if (!steps.length) return 0;
  return Math.round(
    task.steps.filter(v => v && (v === 1 || (typeof v === 'object' && v.done))).length /
      steps.length *
      100
  );
}

export function curStep(task) {
  if (task.ttype === 'edit') return '수정 ' + task.ecnt + '회';
  if (isCustomCat(task.cat)) {
    const items = task.steps.filter(x => x && typeof x === 'object');
    const undone = items.filter(x => !x.done);
    return undone.length ? (undone[0].name || '') : items.length ? '완료' : '할 일 없음';
  }
  const steps = getSteps(task.cat);
  const idx = task.steps.findIndex(v => !v || (typeof v === 'object' && !v.done));
  return idx === -1 ? steps[steps.length - 1] : steps[idx];
}

export function fmtDate(d) {
  return d ? d.slice(5).replace('-', '.') : '—';
}

export function pad(n) {
  return n < 10 ? '0' + n : '' + n;
}

export function getDdayInfo(task) {
  if (task.asap || !task.dueDate || task.status === 'done') return null;
  const diff = Math.ceil(
    (new Date(task.dueDate) - new Date(new Date().toDateString())) / 86400000
  );
  if (diff < 0) return { cls: 'dd-u', label: 'D+' + Math.abs(diff) };
  if (diff === 0) return { cls: 'dd-u', label: 'D-day' };
  if (diff <= 3) return { cls: 'dd-w', label: 'D-' + diff };
  if (diff <= 7) return { cls: 'dd-o', label: 'D-' + diff };
  return null;
}

export function toRow(d) {
  return {
    name: d.name,
    type: d.cat,
    req_date: d.reqDate || null,
    due_date: d.dueDate || null,
    asap: d.asap,
    status: d.status,
    steps: d.steps,
    note: d.note || '',
    task_type: d.ttype || 'new',
    edit_count: d.ecnt || 0,
    pkg_type: d.pkgType || '',
    done_date: d.status === 'done' ? (d.doneDate || null) : null,
    req_time: d.reqTime || '',
    done_time: d.status === 'done' ? (d.doneTime || '') : '',
    items: cleanItems(d.items),
    proposal_count: d.proposalCount || 0,
    final_type: d.finalType || '',
    project_id: d.projectId || null,
    pauses: cleanPauses(d.pauses),
    redo_of: d.redoOf || null,
    ip: String(d.ip || '').trim(),
    reviews: cleanReviews(d.reviews),
  };
}

// 홀드·드롭·외주 이관 기록: [{ type: 'hold'|'drop'|'handoff', ref: 외주 태스크 id, from: 'YYYY-MM-DD', to: '' (아직 멈춤) | 'YYYY-MM-DD'(재개일), reason }]
export function cleanPauses(v) {
  let a = v;
  if (typeof a === 'string') { try { a = JSON.parse(a); } catch { a = []; } }
  if (!Array.isArray(a)) return [];
  return a
    .filter(x => x && x.from && (x.type === 'hold' || x.type === 'drop' || x.type === 'handoff'))
    .map(x => ({ type: x.type, from: x.from, to: x.to || '', reason: x.reason || '', ref: x.ref || null }))
    .sort((x, y) => x.from.localeCompare(y.from));
}

export function openPause(task) {
  const ps = cleanPauses(task.pauses);
  for (let i = ps.length - 1; i >= 0; i--) if (!ps[i].to) return ps[i];
  return null;
}

// IP사 감수 기록: [{ sent: 맡긴 날, done: 회신 받은 날, result: '통과'|'수정요청'|'' (아직 회신 없음), note }]
export function cleanReviews(v) {
  let a = v;
  if (typeof a === 'string') { try { a = JSON.parse(a); } catch { a = []; } }
  if (!Array.isArray(a)) return [];
  return a
    .filter(x => x && x.sent)
    .map(x => ({ sent: x.sent, done: x.done || '', result: x.result || '', note: x.note || '' }))
    .sort((x, y) => x.sent.localeCompare(y.sent));
}

// 회신을 기다리는 중인 감수 (없으면 null)
export function openReview(task) {
  const open = cleanReviews(task.reviews).filter(r => !r.result && !r.done);
  return open.length ? open[open.length - 1] : null;
}

// 감수에 걸린 근무일 수: 맡긴 다음 날부터 회신일(아직이면 오늘)까지
export function reviewDays(r) {
  if (!r || !r.sent || (r.result && !r.done)) return null;
  const a = parseYmd(r.sent), b = parseYmd(r.done || today());
  if (isNaN(a) || isNaN(b) || b < a) return null;
  let n = 0;
  for (const d = new Date(a); d < b;) {
    d.setDate(d.getDate() + 1);
    if (isWorkday(d)) n++;
  }
  return n;
}

// 태스크의 IP. 태스크에 직접 적은 IP가 우선이고, 없으면 연결된 제품의 IP를 따른다.
export function taskIp(t, p) {
  return String((t && t.ip) || '').trim() || (p && p.ip) || '';
}

// ASAP은 감수에 맡기기 전까지만 급한 일이다. 맡긴 뒤에는 IP사 회신을 기다리는 중.
export function isAsap(t) {
  return !!t.asap && !openReview(t);
}

// 그날 일을 멈춘 상태였는지. 멈춘 날과 재개한 날은 일한 날로 본다.
// 감수 회신을 기다리는 날도 내가 일한 날이 아니라서 같이 뺀다.
export function isPausedOn(task, d) {
  const ds = typeof d === 'string' ? d : ymd(d);
  if (cleanPauses(task.pauses).some(p => p.from < ds && (!p.to || ds < p.to))) return true;
  return cleanReviews(task.reviews).some(r => !(r.result && !r.done) && r.sent < ds && (!r.done || ds < r.done));
}

// 멈춰 있던 근무일 수 (요청일 이후 ~ 끝 날짜까지)
export function pausedWorkdays(task, endStr) {
  const ps = cleanPauses(task.pauses);
  if (!ps.length) return 0;
  const end = endStr || task.doneDate || today();
  let n = 0;
  for (const p of ps) {
    const a = parseYmd(p.from);
    const b = parseYmd(p.to || end);
    const lim = parseYmd(end);
    for (const d = new Date(a); ;) {
      d.setDate(d.getDate() + 1);
      if (d > lim || (p.to ? d >= b : d > b)) break;
      if (isWorkday(d) && (!task.reqDate || ymd(d) > task.reqDate)) n++;
    }
  }
  return n;
}

// 진행 중인 일의 경과 근무일 (홀드·드롭 기간 제외)
export function elapsedDays(task) {
  if (!task.reqDate) return null;
  return leadDays({ ...task, doneDate: task.status === 'done' && task.doneDate ? task.doneDate : today() });
}

export function mapTask(r) {
  let s = r.steps;
  if (typeof s === 'string') { try { s = JSON.parse(s); } catch { s = []; } }
  if (!Array.isArray(s)) s = [];
  // 사내 디자인·POSM·프로젝트·일반은 이름이 있는 체크리스트만 쓴다.
  // 카테고리를 바꾸면서 패키지식 단계({done, dates})가 남은 경우 걸러낸다.
  const cat = r.type || 'general';
  if (isCustomCat(cat)) s = s.filter(x => x && typeof x === 'object' && x.name);
  return {
    id: r.id,
    name: r.name,
    cat: r.type || 'general',
    reqDate: r.req_date || '',
    dueDate: r.due_date || '',
    asap: r.asap || false,
    status: r.status || 'waiting',
    steps: s,
    note: r.note || '',
    ttype: r.task_type || 'new',
    ecnt: r.edit_count || 0,
    pkgType: r.pkg_type || '',
    doneDate: r.done_date || '',
    reqTime: r.req_time || '',
    doneTime: r.done_time || '',
    items: cleanItems(r.items),
    proposalCount: r.proposal_count || 0,
    finalType: r.final_type || '',
    projectId: r.project_id || null,
    pauses: cleanPauses(r.pauses),
    redoOf: r.redo_of || null,
    ip: r.ip || '',
    reviews: cleanReviews(r.reviews),
  };
}

// 작업 구성: [{ name, count }] — 이름이 비었거나 수량이 0 이하인 줄은 버린다.
export function cleanItems(v) {
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = []; } }
  if (!Array.isArray(v)) return [];
  return v
    .filter(x => x && typeof x === 'object' && String(x.name || '').trim())
    .map(x => ({ name: String(x.name).trim(), count: Math.max(1, parseInt(x.count) || 1) }));
}

// 작업물 수. 구성을 안 적은 태스크는 1개로 센다.
export function itemTotal(task) {
  const its = task.items || [];
  return its.length ? its.reduce((s, x) => s + x.count, 0) : 1;
}

export function itemsLabel(task) {
  return (task.items || []).map(x => x.name + ' ' + x.count).join(' · ');
}

function hasItem(list, pkgType, word) {
  return list.find(t => t.pkgType === pkgType || (t.items || []).some(x => x.name.includes(word)) || t.name.includes(word));
}

// 제품(프로젝트) 단위 요약: 첫 요청일부터 마지막 완료일까지가 제품 리드타임이다.
export function projectSummary(project, tasks) {
  const list = tasks.filter(t => t.projectId === project.id);
  if (!list.length) return null;
  const reqs  = list.map(t => t.reqDate).filter(Boolean).sort();
  const tasksDone = list.every(t => t.status === 'done');
  const dones = list.map(t => t.doneDate).filter(Boolean).sort();
  const start = reqs[0] || '';
  const state = t => !t ? 'none' : t.status === 'done' ? 'done' : 'doing';
  // 건과 신제품은 볼케이스와 외박스까지 끝나야 제품이 끝난 것으로 본다.
  const required = project.line === 'dry' && project.kind !== 'renewal'
    ? [{ l: '볼케이스', s: state(hasItem(list, 'ballcase', '볼케이스')) }, { l: '외박스', s: state(hasItem(list, 'outer', '외박스') || hasItem(list, 'outer', '외함')) }]
    : [];
  const allDone = tasksDone && required.every(r => r.s === 'done');
  const end = allDone && dones.length ? dones[dones.length - 1] : '';
  return {
    project, list, start, end, allDone, required,
    lead: start ? projectLead(list, start, end || today()) : null,
    paused: list.length > 0 && list.every(t => t.status === 'hold' || t.status === 'drop' || t.status === 'handoff'),
    doneCount: list.filter(t => t.status === 'done').length,
    pieces: list.reduce((s, t) => s + itemTotal(t), 0),
    proposals: list.reduce((s, t) => s + (t.proposalCount || 0), 0),
    edits: list.reduce((s, t) => s + (t.ecnt || 0), 0),
    finalType: (list.find(t => t.finalType) || {}).finalType || '',
  };
}

// 제품의 모든 태스크가 멈춰 있던 날은 빼고 센다
function projectLead(list, start, end) {
  const a = parseYmd(start), b = parseYmd(end);
  if (isNaN(a) || isNaN(b) || b < a) return null;
  let n = 0;
  for (const d = new Date(a); d < b;) {
    d.setDate(d.getDate() + 1);
    if (isWorkday(d) && !(list.length && list.every(t => isPausedOn(t, d)))) n++;
  }
  return n;
}

function parseYmd(v) {
  const [y, m, d] = String(v).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isWorkday(d) {
  const wd = d.getDay();
  return wd !== 0 && wd !== 6 && !KR_HOLIDAYS[ymd(d)];
}

// 리드타임: 요청일 다음 날부터 완료일까지의 근무일 수 (주말·공휴일 제외).
// 같은 날 끝나면 0, 금요일 요청 → 월요일 완료면 1.
export function leadDays(task) {
  if (!task.reqDate || !task.doneDate) return null;
  const a = parseYmd(task.reqDate), b = parseYmd(task.doneDate);
  if (isNaN(a) || isNaN(b) || b < a) return null;
  let n = 0;
  for (const d = new Date(a); d < b;) {
    d.setDate(d.getDate() + 1);
    if (isWorkday(d) && !isPausedOn(task, d)) n++;
  }
  return n;
}

// 당일 처리 건의 소요 시간(분). 요청·완료 시간이 둘 다 있을 때만 계산한다.
export function leadMinutes(task) {
  if (leadDays(task) !== 0 || task.reqDate !== task.doneDate) return null;
  if (!/^\d{2}:\d{2}$/.test(task.reqTime || '') || !/^\d{2}:\d{2}$/.test(task.doneTime || '')) return null;
  const mins = t => parseInt(t.slice(0, 2)) * 60 + parseInt(t.slice(3));
  const m = mins(task.doneTime) - mins(task.reqTime);
  return m >= 0 ? m : null;
}

export function fmtMinutes(m) {
  if (m === null || m === undefined) return '—';
  const h = Math.floor(m / 60), r = Math.round(m % 60);
  return h ? h + '시간' + (r ? ' ' + r + '분' : '') : r + '분';
}

export function fmtLead(d) {
  return d === null || d === undefined ? '—' : d === 0 ? '당일' : d + '일';
}

// 화면 표시용: 당일이고 시간이 있으면 '4시간 45분', 아니면 '당일' / 'N일'
export function leadLabel(task) {
  const m = leadMinutes(task);
  return m !== null ? fmtMinutes(m) : fmtLead(leadDays(task));
}

// 입사 기념일이면 '입사일' 또는 '입사 N주년', 아니면 null
export function anniversary(ds) {
  if (!ds || ds.slice(5) !== JOIN_DATE.slice(5)) return null;
  const n = parseInt(ds.slice(0, 4)) - parseInt(JOIN_DATE.slice(0, 4));
  return n < 0 ? null : n === 0 ? '입사일' : '입사 ' + n + '주년';
}

// 오늘 기준 근속: { days: 입사 며칠째(입사일이 1일째), years: 꽉 채운 햇수 }
export function tenure() {
  const a = parseYmd(JOIN_DATE), b = parseYmd(today());
  if (b < a) return null;
  let years = b.getFullYear() - a.getFullYear();
  if (b.getMonth() < a.getMonth() || (b.getMonth() === a.getMonth() && b.getDate() < a.getDate())) years--;
  return { days: Math.round((b - a) / 86400000) + 1, years };
}

// 기기 시간대 기준 오늘 날짜 (toISOString은 UTC라 한국 오전 9시 전에는 어제로 나온다)
export function ymd(d) {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

export function today() {
  const d = new Date();
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

export function printTasksHtml(tasks, mode) {
  const dt = new Date().toLocaleDateString('ko-KR');
  const thS = 'background:#111111;color:#fff;padding:6px 10px;text-align:left;font-size:10px;border:1px solid #ccc;';
  const tdS = 'padding:5px 10px;font-size:10px;border:1px solid #e0e0e0;vertical-align:top;';
  let html = `<div style="padding:24px;font-family:sans-serif;">
    <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:16px;border-bottom:2px solid #111111;padding-bottom:10px;">
      <div style="font-size:16px;font-weight:700;">업무 현황</div>
      <div style="font-size:11px;color:#888;">${dt}</div>
    </div>`;

  if (mode === 'tasks' || mode === 'dashboard') {
    const act = tasks.filter(t => t.status !== 'done');
    html += `<table style="width:100%;border-collapse:collapse;font-size:10px;">
      <thead><tr>
        <th style="${thS}">프로젝트명</th><th style="${thS}">유형</th>
        <th style="${thS}">단계</th><th style="${thS}">요청일</th>
        <th style="${thS}">기한</th><th style="${thS}">상태</th><th style="${thS}">비고</th>
      </tr></thead><tbody>`;
    act.forEach((t, i) => {
      const cat = CAT[t.cat] || { l: '' };
      const st = STATUS[t.status];
      html += `<tr style="${i % 2 ? 'background:#F6F6F6;' : ''}">
        <td style="${tdS}font-weight:600;">${t.name}</td>
        <td style="${tdS}">${cat.l}</td>
        <td style="${tdS}">${curStep(t)}</td>
        <td style="${tdS}">${fmtDate(t.reqDate)}</td>
        <td style="${tdS}">${t.asap ? 'ASAP' : fmtDate(t.dueDate)}</td>
        <td style="${tdS}">${st.l}</td>
        <td style="${tdS}">${t.note || ''}</td>
      </tr>`;
    });
    html += '</tbody></table>';
  } else if (mode === 'completed') {
    const done = tasks.filter(t => t.status === 'done');
    html += `<table style="width:100%;border-collapse:collapse;font-size:10px;">
      <thead><tr>
        <th style="${thS}">프로젝트명</th><th style="${thS}">유형</th>
        <th style="${thS}">타입</th><th style="${thS}">작업물</th><th style="${thS}">수정횟수</th>
        <th style="${thS}">요청일</th><th style="${thS}">완료일</th>
        <th style="${thS}">리드타임</th><th style="${thS}">비고</th>
      </tr></thead><tbody>`;
    done.forEach((t, i) => {
      const cat = CAT[t.cat] || { l: '' };
      html += `<tr style="${i % 2 ? 'background:#F6F6F6;' : ''}">
        <td style="${tdS}font-weight:600;">${t.name}</td>
        <td style="${tdS}">${cat.l}</td>
        <td style="${tdS}">${t.ttype === 'edit' ? '수정' : '신규'}</td>
        <td style="${tdS}">${itemTotal(t)}개${itemsLabel(t) ? ' (' + itemsLabel(t) + ')' : ''}</td>
        <td style="${tdS}text-align:center;">${t.ecnt || 0}회</td>
        <td style="${tdS}">${fmtDate(t.reqDate)}</td>
        <td style="${tdS}">${fmtDate(t.doneDate)}</td>
        <td style="${tdS}">${leadLabel(t)}${t.asap ? ' (ASAP)' : ''}</td>
        <td style="${tdS}">${t.note || ''}</td>
      </tr>`;
    });
    html += '</tbody></table>';
  }
  html += '</div>';
  return html;
}
