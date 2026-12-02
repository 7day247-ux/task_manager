import React, { useEffect, useRef } from 'react';
import Icon from '../components/Icon';
import { STATUS, CAT } from '../utils/constants';
import { fmtDate, pct, getDdayInfo, today, ymd, tenure, anniversary, isAsap } from '../utils/helpers';

function DonutCard({ id, label, percent, color, desc, onClick }) {
  const fillRef = useRef(null);
  const C = 2 * Math.PI * 35;

  useEffect(() => {
    const el = fillRef.current;
    if (!el) return;
    const timer = setTimeout(() => {
      el.style.strokeDasharray = C;
      el.style.strokeDashoffset = C - (percent / 100) * C;
      el.setAttribute('stroke', color);
    }, 200);
    return () => clearTimeout(timer);
  }, [percent, color, C]);

  return (
    <div className="dc-card" onClick={onClick} style={{ cursor: 'pointer' }}>
      <div className="dc-lbl">{label}</div>
      <div className="donut-w">
        <svg className="donut-svg" viewBox="0 0 90 90">
          <circle className="donut-bg" cx="45" cy="45" r="35" />
          <circle ref={fillRef} className="donut-fill" cx="45" cy="45" r="35" stroke={color} />
        </svg>
        <div className="donut-num">{percent}%</div>
      </div>
      <div className="dc-desc">{desc}</div>
    </div>
  );
}

export default function Dashboard({ tasks, onGoTaskFilter, onSignOut, onChangePassword }) {
  const now    = new Date();
  const days   = ['일', '월', '화', '수', '목', '금', '토'];
  const dateStr = (now.getMonth() + 1) + '월 ' + now.getDate() + '일 ' + days[now.getDay()] + '요일';

  const inprog  = tasks.filter(t => t.status === 'inprogress');
  const active  = tasks.filter(t => t.status !== 'done' && t.status !== 'drop' && t.status !== 'handoff');
  const hold    = tasks.filter(t => t.status === 'hold');
  const asapAll = tasks.filter(t => t.asap);
  const asapDone = tasks.filter(t => t.asap && t.status === 'done');

  const p1 = inprog.length ? Math.round(inprog.reduce((s, t) => s + pct(t), 0) / inprog.length) : 0;
  const p2 = active.length ? Math.round(hold.length / active.length * 100) : 0;
  const p3 = asapAll.length ? Math.round(asapDone.length / asapAll.length * 100) : 0;

  const todayStr = today();
  const todayT = tasks.filter(t => (t.dueDate === todayStr || isAsap(t)) && t.status !== 'done' && t.status !== 'drop' && t.status !== 'handoff');
  const weekEnd = new Date(now); weekEnd.setDate(weekEnd.getDate() + (6 - now.getDay()));
  const weekT = tasks.filter(t => {
    if (!t.dueDate || t.status === 'done' || t.status === 'drop' || t.status === 'handoff') return false;
    return t.dueDate >= todayStr && t.dueDate <= ymd(weekEnd);
  }).sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  return (
    <div className="page on">
      <div className="dg">
        <div className="dg-date">{dateStr}
          <button className="dg-out" onClick={onChangePassword}>비밀번호 변경</button>
          <button className="dg-out" onClick={onSignOut}>로그아웃</button>
        </div>
        <div className="dg-hello">안녕하세요, Sunhee님</div>
        {tenure() && (
          <div className="dg-tenure">
            {anniversary(today()) && <span className="dg-anniv"><Icon name="party" size={13} /> 오늘은 {anniversary(today())}이에요</span>}
            입사 {tenure().days.toLocaleString()}일째{tenure().years > 0 ? ' · 만 ' + tenure().years + '년' : ''} · {tenure().years + 1}년차
          </div>
        )}
      </div>

      <div className="dc">
        <DonutCard label="진행중 완료율" percent={p1} color="#FF7A1A"
          desc={`진행중 ${inprog.length}건 평균`} onClick={() => onGoTaskFilter('inprogress')} />
        <DonutCard label="홀드 비율" percent={p2} color="#7A7A7A"
          desc={`전체 중 홀드 ${hold.length}건`} onClick={() => onGoTaskFilter('hold')} />
        <DonutCard label="ASAP 처리율" percent={p3} color="#111111"
          desc={`ASAP ${asapAll.length}건 중 ${asapDone.length}건 완료`} onClick={() => onGoTaskFilter('asap')} />
      </div>

      <div className="ds">
        <div className="ds-card">
          <div className="ds-title"><Icon name="urgent" size={15} /> 오늘 마감 &amp; ASAP</div>
          {!todayT.length
            ? <div className="ds-empty">오늘 마감 태스크가 없어요</div>
            : todayT.map(t => <TaskRow key={t.id} task={t} />)
          }
        </div>
        <div className="ds-card">
          <div className="ds-title"><Icon name="week" size={15} /> 이번 주 마감</div>
          {!weekT.length
            ? <div className="ds-empty">이번 주 마감 태스크가 없어요</div>
            : weekT.map(t => <TaskRow key={t.id} task={t} />)
          }
        </div>
      </div>
    </div>
  );
}

function TaskRow({ task }) {
  const cat = CAT[task.cat] || { i: '' };
  const dd  = getDdayInfo(task);
  return (
    <div className="ds-item">
      <span className="ds-ico"><Icon name={cat.i} size={15} /></span>
      <span className="ds-name">{task.name}</span>
      {isAsap(task)
        ? <span className="asap-t" style={{ fontSize: 11 }}>ASAP</span>
        : <span className="ds-due">{fmtDate(task.dueDate)}{dd && <span className={'dday ' + dd.cls} style={{ marginLeft: 4 }}>{dd.label}</span>}</span>
      }
    </div>
  );
}
