import React, { useState } from 'react';
import Icon from '../components/Icon';
import { CAT, PRODUCT_LINE, PRODUCT_CAT } from '../utils/constants';
import { isCustomCat, getSteps, pct, openPause, pausedWorkdays, elapsedDays, openReview, reviewDays, cleanReviews, taskIp, isAsap } from '../utils/helpers';
import TaskTable from '../components/TaskTable';
import LeadTimeModal from '../components/LeadTimeModal';
import ProjectsModal from '../components/ProjectsModal';

const VIEWS = [
  { id: 'cat', label: '카테고리별' },
  { id: 'due', label: '마감일순' },
  { id: 'req', label: '요청일순' },
  { id: 'all', label: '전체 목록' },
  { id: 'review', label: '감수 중' },
  { id: 'hold', label: '홀드' },
  { id: 'handoff', label: '외주 이관' },
  { id: 'drop', label: '드롭' },
];

const md = d => (d ? d.slice(5).replace('-', '.') : '');

const ssGet = (k, d) => { try { return sessionStorage.getItem(k) || d; } catch { return d; } };
const ssSet = (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* 저장 안 돼도 괜찮음 */ } };

export default function Tasks({ tasks: allTasks, projects = [], onOpenTask, filterStatus, onReload, showToast }) {
  const [ltOpen, setLtOpen] = useState(false);
  const [pmOpen, setPmOpen] = useState(false);
  // 제품 필터: 건과/빙과 → 구분(콘 등), IP. 화면을 옮겨도 유지한다.
  const [line, setLine] = useState(() => ssGet('tk-line', 'all'));
  const [pcat, setPcat] = useState(() => ssGet('tk-pcat', ''));
  const [ip, setIp]     = useState(() => ssGet('tk-ip', ''));
  const pickLine = v => { setLine(v); setPcat(''); ssSet('tk-line', v); ssSet('tk-pcat', ''); };
  const pickCat  = v => { const n = pcat === v ? '' : v; setPcat(n); ssSet('tk-pcat', n); };
  const pickIp   = v => { setIp(v); ssSet('tk-ip', v); };

  const pById = {}; projects.forEach(p => { pById[p.id] = p; });
  const match = t => {
    const p = pById[t.projectId];
    if (line !== 'all' && (!p || p.line !== line)) return false;
    if (pcat && (!p || p.category !== pcat)) return false;
    const tip = taskIp(t, p);
    if (ip === '__nb' && (!p || tip)) return false;
    if (ip && ip !== '__nb' && tip !== ip) return false;
    return true;
  };
  const tasks = allTasks.filter(match);
  const live = allTasks.filter(t => t.status !== 'done' && t.status !== 'drop');
  const lineCnt = l => live.filter(t => { const p = pById[t.projectId]; return p && p.line === l; }).length;
  const catCnt = c => live.filter(t => { const p = pById[t.projectId]; return p && p.line === line && p.category === c; }).length;
  const ips = [...new Set(allTasks.map(t => taskIp(t, pById[t.projectId])).filter(Boolean))].sort();
  const reviewN = tasks.filter(t => t.status !== 'done' && t.status !== 'drop' && openReview(t)).length;
  const filtered = line !== 'all' || pcat || ip;
  const [tv, setTv] = useState(filterStatus === 'hold' ? 'hold' : filterStatus ? 'all' : 'cat');

  const active = filterStatus === 'asap'
    ? tasks.filter(t => isAsap(t) && t.status !== 'done')
    : filterStatus
      ? tasks.filter(t => t.status === filterStatus)
      : tasks.filter(t => t.status !== 'done' && t.status !== 'drop' && t.status !== 'handoff');

  function renderContent() {
    if (tv === 'review') {
      const list = tasks
        .filter(t => t.status !== 'done' && t.status !== 'drop' && openReview(t))
        .map(t => ({ t, r: openReview(t) }))
        .sort((a, b) => a.r.sent.localeCompare(b.r.sent));
      if (!list.length) return <div className="mt-empty">감수를 기다리는 일이 없어요.</div>;
      return (
        <div className="hd-list">
          {list.map(({ t, r }) => {
            const n = reviewDays(r);
            const ipn = taskIp(t, pById[t.projectId]);
            return (
              <button key={t.id} className="hd-row" onClick={() => onOpenTask(t.id)}>
                <span className="hd-d">{md(r.sent)}<small>맡김</small></span>
                <span className="hd-main">
                  <span className="hd-name">{t.name}{ipn && <span className="tk-ip" style={{ marginLeft: 6, fontSize: 11 }}>{ipn}</span>}</span>
                  {r.note && <span className="hd-reason">{r.note}</span>}
                  <span className="hd-meta">{n ? n + '근무일째 기다리는 중' : '오늘 맡김'} · {cleanReviews(t.reviews).length}번째 감수</span>
                </span>
              </button>
            );
          })}
        </div>
      );
    }

    if (tv === 'hold' || tv === 'drop' || tv === 'handoff') {
      const TL = { hold: '홀드', drop: '드롭', handoff: '외주 이관' }[tv];
      const list = tasks
        .filter(t => t.status === tv)
        .map(t => ({ t, p: openPause(t) }))
        .sort((a, b) => ((b.p && b.p.from) || '').localeCompare((a.p && a.p.from) || ''));
      if (!list.length) return <div className="mt-empty">{TL}된 일이 없어요.</div>;
      return (
        <div className="hd-list">
          {list.map(({ t, p }) => {
            const el = elapsedDays(t);
            const pd = pausedWorkdays(t);
            return (
              <button key={t.id} className="hd-row" onClick={() => onOpenTask(t.id)}>
                <span className="hd-d">{p ? md(p.from) : '—'}<small>{TL}</small></span>
                <span className="hd-main">
                  <span className="hd-name">{t.name}<span className={'bdg ' + (CAT[t.cat] || {}).b}>{(CAT[t.cat] || {}).l}</span></span>
                  {p && p.reason && <span className="hd-reason">{p.reason}</span>}
                  <span className="hd-meta">
                    요청 {md(t.reqDate) || '—'}
                    {el !== null && <> · 일한 기간 {el === 0 ? '당일' : el + '일'}</>}
                    {tv !== 'drop' && pd > 0 && <> · {tv === 'handoff' ? '이관한 지' : '멈춘 지'} {pd}일</>}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      );
    }

    if (tv === 'cat') {
      return Object.entries(CAT).map(([key, meta]) => {
        const rows = active.filter(t => t.cat === key);
        if (filtered && !rows.length) return null;
        return (
          <div key={key} className="tcat">
            <div className="tcat-hd">
              <span className="tcat-ico"><Icon name={meta.i} size={18} /></span>
              <span className="tcat-ttl">{meta.l}</span>
              <span className="tcat-cnt">{rows.length}건</span>
              <button className="btn btn-sm btn-p tcat-add" onClick={() => onOpenTask(null, key)}>+ 추가</button>
            </div>
            <div className="ttbl">
              <TaskTable rows={rows} projects={projects} onRowClick={onOpenTask} />
            </div>
          </div>
        );
      });
    }

    const sorted = [...active];
    if (tv === 'due') {
      sorted.sort((a, b) => {
        if (isAsap(a) && !isAsap(b)) return -1;
        if (!isAsap(a) && isAsap(b)) return 1;
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.localeCompare(b.dueDate);
      });
    } else if (tv === 'req') {
      sorted.sort((a, b) => {
        if (!a.reqDate && !b.reqDate) return 0;
        if (!a.reqDate) return 1;
        if (!b.reqDate) return -1;
        return a.reqDate.localeCompare(b.reqDate);
      });
    }

    return (
      <div className="ttbl">
        <TaskTable rows={sorted} projects={projects} onRowClick={onOpenTask} />
      </div>
    );
  }

  return (
    <div className="page on">
      <div className="ph">
        <div>
          <div className="pt">태스크</div>
          <div className="ps">전체 업무 현황</div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn" onClick={() => setPmOpen(true)}>제품</button>
        <button className="btn" onClick={() => setLtOpen(true)}>리드타임</button>
        <button className="btn btn-p" onClick={() => onOpenTask(null, 'pkg')}>
          <span>+</span><span className="hide-mobile"> 새 태스크</span>
        </button>
        </div>
      </div>
      {ltOpen && <LeadTimeModal tasks={allTasks} projects={projects} onClose={() => setLtOpen(false)} />}
      {pmOpen && <ProjectsModal projects={projects} onReload={onReload} showToast={showToast} onClose={() => setPmOpen(false)} />}

      <div className="tb">
        {VIEWS.map(v => (
          <button key={v.id} className={'chip' + (tv === v.id ? ' on' : '')} onClick={() => setTv(v.id)}>
            {v.label}{v.id === 'review' && reviewN > 0 ? ' ' + reviewN : ''}
          </button>
        ))}
      </div>

      <div className="tk-filter">
        {[['all', '전체'], ['dry', PRODUCT_LINE.dry], ['ice', PRODUCT_LINE.ice]].map(([k, l]) => (
          <button key={k} className={'chip chip-s' + (line === k ? ' on' : '')} onClick={() => pickLine(k)}>
            {l}{k !== 'all' && <small> {lineCnt(k)}</small>}
          </button>
        ))}
        {ips.length > 0 && (
          <select className={'fs tk-ipsel' + (ip ? ' on' : '')} value={ip} onChange={e => pickIp(e.target.value)}>
            <option value="">모든 IP</option>
            <option value="__nb">NB (자체 제품)</option>
            {ips.map(n => <option key={n} value={n}>{n}</option>)}
          </select>
        )}
      </div>
      {PRODUCT_CAT[line] && (
        <div className="tk-filter tk-sub">
          {PRODUCT_CAT[line].map(c => (
            <button key={c} className={'chip chip-s' + (pcat === c ? ' on' : '')} onClick={() => pickCat(c)}>
              {c}<small> {catCnt(c)}</small>
            </button>
          ))}
        </div>
      )}

      <div id="tasks-wrap">{renderContent()}</div>
    </div>
  );
}
