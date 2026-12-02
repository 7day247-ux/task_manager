import React, { useState } from 'react';
import Icon from './Icon';
import { isWorkday, cleanReviews, reviewDays, taskIp } from '../utils/helpers';

// 부자재 리드타임: 최종 디자인 데이터 이관 → 공장 입고까지 (주 단위, 손메모 기준)
// max가 없으면 단일 기간, weeks가 null이면 기간 미정
export const LEAD_TIMES = [
  { cat: '젤리', items: [{ name: '파우치', min: 3 }, { name: 'B/C (RRP 박스)', min: 2 }, { name: '외박스', min: null }] },
  { cat: '와플', items: [{ name: '필름', min: 2, max: 3 }, { name: '지케이스', min: null }] },
  { cat: '캔디', items: [{ name: '인쇄포장', min: 2, max: 3 }, { name: '대봉투(필름)', min: 3 }] },
  { cat: '바',   items: [{ name: '필름', min: 2 }] },
  { cat: '콘',   items: [{ name: '리드지', min: 5 }, { name: '바디', min: 4 }] },
  { cat: '샌드', items: [{ name: '필름', min: 2, max: 3 }] },
  { cat: '모나카', items: [{ name: '필름', min: 2, max: 3 }] },
  { cat: '튜브', items: [{ name: '필름', min: 2, max: 3 }] },
];

const pad = n => String(n).padStart(2, '0');
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
// 이관일 다음 날부터 근무일(주말·공휴일 제외) n일째 되는 날. 주 단위 기간은 ×5 근무일.
function addWorkdays(d, n) {
  const [y, m, dd] = d.split('-').map(Number);
  const t = new Date(y, m - 1, dd);
  let left = n;
  while (left > 0) {
    t.setDate(t.getDate() + 1);
    if (isWorkday(t)) left--;
  }
  return (t.getMonth() + 1) + '/' + t.getDate() + '(' + DOW[t.getDay()] + ')';
}
function today() {
  const d = new Date();
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

// 내 기록으로 본 감수 리드타임: IP별 회신까지 걸린 근무일
function reviewStats(tasks, projects) {
  const pById = {}; projects.forEach(p => { pById[p.id] = p; });
  const by = {};
  tasks.forEach(t => {
    const ip = taskIp(t, pById[t.projectId]) || '(IP 미입력)';
    cleanReviews(t.reviews).forEach(r => {
      if (!r.done) return;
      const n = reviewDays(r);
      if (n === null) return;
      (by[ip] = by[ip] || []).push(n);
    });
  });
  const rows = Object.entries(by).map(([ip, a]) => ({ ip, n: a.length, avg: a.reduce((s, x) => s + x, 0) / a.length, max: Math.max(...a) }));
  const all = Object.values(by).flat();
  return { rows: rows.sort((x, y) => y.avg - x.avg), total: all.length, avg: all.length ? all.reduce((s, x) => s + x, 0) / all.length : null };
}

export default function LeadTimeModal({ tasks = [], projects = [], onClose }) {
  const [date, setDate] = useState(today());
  const [tab, setTab] = useState('parts');
  const rv = reviewStats(tasks, projects);

  return (
    <div className="ovl" style={{ display: 'flex' }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" style={{ maxWidth: 460 }} onClick={e => e.stopPropagation()}>
        <div className="mhd">
          <div>
            <div className="mhd-t">리드타임</div>
            <div className="mhd-s">{tab === 'parts' ? '최종 데이터 이관 → 공장 입고까지' : 'IP사에 감수를 맡기고 → 회신까지'}</div>
          </div>
          <button className="xbtn" onClick={onClose} aria-label="닫기"><Icon name="x" size={20} /></button>
        </div>
        <div className="mbd">
          <div className="lb-seg" style={{ marginBottom: 14 }}>
            <button type="button" className={tab === 'parts' ? 'on' : ''} style={{ flex: 1 }} onClick={() => setTab('parts')}>부자재</button>
            <button type="button" className={tab === 'review' ? 'on' : ''} style={{ flex: 1 }} onClick={() => setTab('review')}>감수</button>
          </div>
          {tab === 'review' && (
            <>
              {rv.total === 0
                ? <div className="lt-hint">아직 회신까지 끝난 감수 기록이 없어요. 태스크에서 감수를 맡기고 회신을 기록하면 IP별 평균이 여기에 쌓여요.</div>
                : (
                  <>
                    <div className="lt-hint">회신까지 끝난 {rv.total}건 기준 · 근무일(주말·공휴일 제외), 맡긴 다음 날부터 회신일까지</div>
                    <div className="lt-g">
                      <div className="lt-cat">전체 평균 <span className="rv-stat"><b>{rv.avg.toFixed(1)}일</b></span></div>
                      {rv.rows.map(r => (
                        <div key={r.ip} className="lt-row">
                          <span className="lt-name">{r.ip}</span>
                          <span className="lt-wk" style={{ width: 'auto' }}>평균 {r.avg.toFixed(1)}일</span>
                          <span className="lt-due" style={{ width: 'auto', minWidth: 90 }}>최대 {r.max}일 · {r.n}회</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
            </>
          )}
          {tab === 'parts' && <><label className="lt-calc">
            <span>데이터 이관일</span>
            <input className="fi" type="date" value={date} onChange={e => setDate(e.target.value)} />
          </label>
          <div className="lt-hint">이관일을 넣으면 입고 예상일이 계산돼요 (주말·공휴일 제외 근무일 기준, 범위는 늦은 쪽).</div>
          {LEAD_TIMES.map(g => (
            <div key={g.cat} className="lt-g">
              <div className="lt-cat">{g.cat}</div>
              {g.items.map(it => (
                <div key={it.name} className="lt-row">
                  <span className="lt-name">{it.name}</span>
                  <span className="lt-wk">{it.min == null ? '—' : it.max ? it.min + '~' + it.max + '주' : it.min + '주'}</span>
                  <span className="lt-due">{it.min == null || !date ? '' : addWorkdays(date, (it.max || it.min) * 5)}</span>
                </div>
              ))}
            </div>
          ))}</>}
        </div>
      </div>
    </div>
  );
}
