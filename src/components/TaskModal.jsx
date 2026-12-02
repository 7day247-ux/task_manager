import React, { useState, useEffect } from 'react';
import Icon from './Icon';
import { CAT, TYPE_LABELS, TYPE_FIELD_LABEL, ITEM_SUGGEST, POSM_LABELS, PRODUCT_LINE, PRODUCT_CAT } from '../utils/constants';
import ImageGrid, { UploadButton } from './ImageGrid';
import OutsourceFields, { EMPTY_ORDER } from './OutsourceFields';
import { api, getSteps, isCustomCat, toRow, leadLabel, today, cleanPauses, openPause, pausedWorkdays, elapsedDays, cleanReviews, reviewDays } from '../utils/helpers';

const INIT_TASK = {
  name: '', cat: 'pkg', reqDate: '', dueDate: '', asap: false,
  status: 'waiting', note: '', ttype: 'new', pkgType: '', ecnt: 0, steps: [], doneDate: '', reqTime: '', doneTime: '',
  items: [], proposalCount: 0, finalType: '', projectId: null, pauses: [], redoOf: null, ip: '', reviews: [],
};

export default function TaskModal({ task, tasks, projects = [], images = [], imageComments = [], products = [], orders = [], onOpenDoc, onReloadImages, defaultCat, onClose, onSaved, showToast }) {
  const isEdit = !!task;
  const [form, setForm]     = useState(() => (!task && defaultCat ? { ...INIT_TASK, cat: defaultCat } : INIT_TASK));
  const [csteps, setCsteps] = useState([]);
  const [ctrVal, setCtrVal] = useState(0);
  const [newProjects, setNewProjects] = useState([]);
  const [np, setNp] = useState(null); // 새 제품 입력 중일 때 { name, line, kind }
  const savedOrder = task ? orders.find(o => String(o.task_id) === String(task.id)) : null;
  const [order, setOrder] = useState(() => (savedOrder ? { ...EMPTY_ORDER, ...savedOrder } : { ...EMPTY_ORDER }));

  useEffect(() => {
    if (task) {
      setForm({
        name: task.name, cat: task.cat, reqDate: task.reqDate, dueDate: task.dueDate,
        asap: task.asap, status: task.status, note: task.note, ttype: task.ttype,
        pkgType: task.pkgType, ecnt: task.ecnt, steps: task.steps, doneDate: task.doneDate || '',
        reqTime: task.reqTime || '', doneTime: task.doneTime || '',
        items: task.items || [], proposalCount: task.proposalCount || 0,
        finalType: task.finalType || '', projectId: task.projectId || null,
        pauses: cleanPauses(task.pauses), redoOf: task.redoOf || null,
        ip: task.ip || '', reviews: cleanReviews(task.reviews),
      });
      setCtrVal(task.ecnt || 0);
      if (isCustomCat(task.cat)) {
        setCsteps(task.steps.filter(x => x && typeof x === 'object' && x.name).map(x => ({ name: x.name, done: x.done })));
      } else {
        setCsteps(task.steps.map(v => {
          if (v && typeof v === 'object' && !Array.isArray(v)) return v;
          return { done: !!v, dates: [] };
        }));
      }
    } else {
      setForm({ ...INIT_TASK, cat: defaultCat || 'pkg', reqDate: today() });
      setCsteps([]);
      setCtrVal(0);
    }
  }, [task]);

  const set = (key, val) => setForm(f => ({ ...f, [key]: val }));

  const catSteps = getSteps(form.cat);
  const isCust   = isCustomCat(form.cat);
  const showEdit  = form.cat !== 'project' && form.cat !== 'outsource';
  const showVari  = form.cat !== 'project' && form.cat !== 'outsource';

  // ── 작업 구성 (종류 + 개수) ──
  const allProjects = [...projects, ...newProjects];
  const curProject  = allProjects.find(p => p.id === form.projectId);
  // 제품 고르기 목록: 진행 중인 제품을 빙과·건과·기타로 묶고, 그 안에서 구분(바·콘…) 순. 보류·완료는 맨 아래.
  const byCat = (a, b) => (a.category || '힣').localeCompare(b.category || '힣') || a.name.localeCompare(b.name);
  const isOpen = p => (p.status || 'active') === 'active' || p.id === form.projectId;
  const projGroups = [
    { label: '빙과', list: allProjects.filter(p => isOpen(p) && p.line === 'ice').sort(byCat) },
    { label: '건과', list: allProjects.filter(p => isOpen(p) && p.line === 'dry').sort(byCat) },
    { label: '기타', list: allProjects.filter(p => isOpen(p) && p.line !== 'ice' && p.line !== 'dry').sort(byCat) },
    { label: '보류·완료', list: allProjects.filter(p => !isOpen(p)).sort(byCat) },
  ].filter(g => g.list.length);
  const ipNames = [...new Set([...allProjects.map(p => p.ip), ...(tasks || []).map(t => t.ip)].filter(Boolean))].sort();
  // 이 태스크의 IP: 직접 적은 것이 먼저, 없으면 제품의 IP. IP가 있으면 감수를 거친다.
  const effIp = (form.ip || '').trim() || (curProject && curProject.ip) || '';
  const outTasksAll = (tasks || []).filter(t => t.cat === 'outsource' && (!task || t.id !== task.id));
  const redoers = task && form.cat === 'outsource' ? (tasks || []).filter(t => t.redoOf === task.id) : [];
  const suggest = form.cat === 'general' ? []
    : form.cat === 'posm' ? Object.values(POSM_LABELS).filter(v => v !== '기타')
    : curProject && ITEM_SUGGEST[curProject.line] ? ITEM_SUGGEST[curProject.line]
    : [...ITEM_SUGGEST.dry, ...ITEM_SUGGEST.ice];
  const itemSum = form.items.reduce((s, x) => s + x.count, 0);

  function addItem(name) {
    name = (name || '').trim();
    if (!name) return;
    setForm(f => {
      const i = f.items.findIndex(x => x.name === name);
      const items = i >= 0
        ? f.items.map((x, j) => j === i ? { ...x, count: x.count + 1 } : x)
        : [...f.items, { name, count: 1 }];
      return { ...f, items };
    });
  }

  function bumpItem(i, d) {
    setForm(f => {
      const items = f.items.map((x, j) => j === i ? { ...x, count: x.count + d } : x).filter(x => x.count > 0);
      const finalType = items.some(x => x.name === f.finalType) ? f.finalType : '';
      return { ...f, items, finalType };
    });
  }

  async function createProject() {
    if (!np || !np.name.trim()) return;
    try {
      const rows = await api('projects', {
        method: 'POST', headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ name: np.name.trim(), kind: np.kind, line: np.line, category: np.category || '', ip: (np.ip || '').trim(), status: 'active' }),
      });
      if (rows && rows[0]) {
        setNewProjects(prev => [...prev, rows[0]]);
        set('projectId', rows[0].id);
      }
      setNp(null);
    } catch (e) { showToast('제품 추가 실패: ' + e.message, true); }
  }

  function getStepObj(i) {
    const v = csteps[i];
    if (v && typeof v === 'object' && !Array.isArray(v)) return v;
    return { done: !!v, dates: [] };
  }

  function togS(i) {
    const obj = getStepObj(i);
    const updated = { ...obj, done: !obj.done };
    if (updated.done && (!obj.dates || !obj.dates.length)) {
      const now = new Date();
      updated.dates = [(now.getMonth() + 1) + '.' + now.getDate()];
    }
    setCsteps(prev => { const n = [...prev]; n[i] = updated; return n; });
  }

  function addStepDate(i) {
    const d = prompt('날짜 입력 (예: 4.15)', '');
    if (!d || !d.trim()) return;
    const obj = getStepObj(i);
    const updated = { ...obj, dates: [...(obj.dates || []), d.trim()] };
    setCsteps(prev => { const n = [...prev]; n[i] = updated; return n; });
  }

  function removeStepDate(i, di) {
    const obj = getStepObj(i);
    const dates = [...(obj.dates || [])];
    dates.splice(di, 1);
    setCsteps(prev => { const n = [...prev]; n[i] = { ...obj, dates }; return n; });
  }

  function togG(i) {
    const its = csteps.filter(x => x && typeof x === 'object');
    its[i] = { ...its[i], done: !its[i].done };
    setCsteps(its);
  }

  function addCStep(val) {
    if (!val) return;
    setCsteps(prev => [...prev, { name: val, done: false }]);
  }

  function delCS(i) {
    const its = csteps.filter(x => x && typeof x === 'object');
    its.splice(i, 1);
    setCsteps(its);
  }

  async function save() {
    if (!form.name.trim()) return;
    const sArr = catSteps;
    let steps;
    if (form.ttype === 'edit') {
      steps = [];
    } else if (isCust) {
      steps = csteps.filter(x => x && typeof x === 'object' && x.name);
    } else {
      const padded = [...csteps];
      while (padded.length < sArr.length) padded.push(0);
      steps = padded.slice(0, sArr.length).map(v => {
        if (v && typeof v === 'object' && !Array.isArray(v)) return { done: !!v.done, dates: v.dates || [] };
        return { done: !!v, dates: [] };
      });
    }
    const data = {
      name: form.name.trim(), cat: form.cat, reqDate: form.reqDate,
      dueDate: form.asap ? '' : form.dueDate, asap: form.asap,
      status: form.status, steps, note: form.note.trim(),
      ttype: form.ttype, ecnt: ctrVal,
      pkgType: form.pkgType,
      doneDate: form.status === 'done' ? (form.doneDate || today()) : '',
      reqTime: form.reqTime, doneTime: form.doneTime,
      items: form.items, proposalCount: form.proposalCount,
      finalType: form.finalType, projectId: form.projectId,
      pauses: form.pauses,
      redoOf: form.cat === 'outsource' ? null : form.redoOf,
      ip: (form.ip || '').trim(), reviews: cleanReviews(form.reviews),
    };
    onClose();
    showToast('저장 중...');
    try {
      let taskId = task ? task.id : null;
      if (task) {
        await api('tasks?id=eq.' + task.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(toRow(data)) });
      } else {
        const res = await api('tasks', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(toRow(data)) });
        taskId = (Array.isArray(res) ? res[0] : res || {}).id;
      }
      if (form.cat === 'outsource' && taskId) {
        const { id: oid, created_at, ...rest } = order;
        const body = JSON.stringify({ ...rest, task_id: taskId, updated_at: new Date().toISOString() });
        if (oid) await api('outsource_orders?id=eq.' + oid, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body });
        else await api('outsource_orders', { method: 'POST', headers: { Prefer: 'return=minimal' }, body });
      }
      await onSaved();
    } catch (e) { showToast('저장 실패: ' + e.message, true); }
  }

  async function delTask() {
    if (!task) return;
    if (!confirm('이 태스크를 삭제할까요?')) return;
    onClose();
    showToast('삭제 중...');
    try {
      await api('tasks?id=eq.' + task.id, { method: 'DELETE' });
      await onSaved();
    } catch (e) { showToast('삭제 실패: ' + e.message, true); }
  }

  async function copyTask() {
    if (!task) return;
    onClose();
    showToast('복사 중...');
    const sc = task.ttype === 'edit' ? [] : isCust
      ? task.steps.filter(x => x && typeof x === 'object').map(x => ({ name: x.name, done: false }))
      : getSteps(task.cat).map(() => 0);
    const data = {
      name: task.name + ' (복사)', cat: task.cat, reqDate: today(),
      dueDate: '', asap: false, status: 'waiting', steps: sc,
      note: '', ttype: task.ttype, ecnt: 0, pkgType: task.pkgType || '', doneDate: '', reqTime: '', doneTime: '',
      items: task.items || [], proposalCount: 0, finalType: '', projectId: task.projectId || null, pauses: [], ip: task.ip || '', reviews: [],
    };
    try {
      await api('tasks', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(toRow(data)) });
      await onSaved();
    } catch (e) { showToast('복사 실패: ' + e.message, true); }
  }

  const custSteps = csteps.filter(x => x && typeof x === 'object');

  return (
    <div className="ovl" style={{ display: 'flex' }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="mhd">
          <div>
            <div className="mhd-t">{task ? task.name : '새 태스크'}</div>
            {task && <div className="mhd-s">{(CAT[task.cat] || { l: '' }).l + ' · ' + { waiting: '대기', inprogress: '진행중', hold: '홀드', drop: '드롭', handoff: '외주 이관', done: '완료' }[task.status]}</div>}
          </div>
          <button className="xbtn" onClick={onClose} aria-label="닫기"><Icon name="x" size={20} /></button>
        </div>

        <div className="mbd">
          {(form.status === 'hold' || form.status === 'drop' || form.status === 'handoff') && (() => {
            const op = openPause(form);
            return (
              <div className="hban" style={{ display: 'flex' }}>
                <Icon name="alert" size={15} />
                {form.status === 'hold' ? '홀드' : form.status === 'drop' ? '드롭' : '외주 이관'} 상태예요{op ? ` (${op.from.slice(5).replace('-', '.')}부터${op.reason ? ' · ' + op.reason : ''})` : ''}. 아래 상태에서 재개할 수 있어요.
              </div>
            );
          })()}

          <div className="two">
            <div className="fg">
              <label className="fl">프로젝트명</label>
              <input className="fi" placeholder="[견과] 신제품" value={form.name}
                onChange={e => set('name', e.target.value)} />
            </div>
            <div className="fg">
              <label className="fl">카테고리</label>
              <select className="fs" value={form.cat}
                onChange={e => { set('cat', e.target.value); set('pkgType', ''); if (e.target.value === 'project') set('ttype', 'new'); }}>
                <option value="pkg">패키지 디자인</option>
                <option value="inhouse">사내 디자인</option>
                <option value="posm">POSM</option>
                <option value="outsource">외주</option>
                <option value="project">프로젝트</option>
                <option value="general">일반 업무</option>
              </select>
            </div>
          </div>

          <div className="fg">
            <label className="fl">업무 타입</label>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer', color: '#111111' }}>
                <input type="radio" name="ttype" value="new" checked={form.ttype === 'new'}
                  onChange={() => set('ttype', 'new')} /> 신규
              </label>
              {showEdit && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer', color: '#111111' }}>
                  <input type="radio" name="ttype" value="edit" checked={form.ttype === 'edit'}
                    onChange={() => set('ttype', 'edit')} /> 수정
                </label>
              )}
              {showVari && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer', color: '#111111' }}>
                  <input type="radio" name="ttype" value="variation" checked={form.ttype === 'variation'}
                    onChange={() => set('ttype', 'variation')} /> 베리에이션
                </label>
              )}
            </div>
          </div>

          {form.cat !== 'general' && (
            <div className="fg">
              <label className="fl">제품 (선택)</label>
              <div className="dt-row">
                <select className="fs" style={{ flex: 1, minWidth: 0 }} value={form.projectId || ''}
                  onChange={e => set('projectId', e.target.value ? parseInt(e.target.value) : null)}>
                  <option value="">연결 안함</option>
                  {projGroups.map(g => (
                    <optgroup key={g.label} label={g.label + ' ' + g.list.length}>
                      {g.list.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.name}{p.category ? ' · ' + p.category : ''}{p.ip && !p.name.includes(p.ip) ? ' · ' + p.ip : ''}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                {!np && <button type="button" className="btn btn-sm" onClick={() => setNp({ name: '', line: 'ice', kind: 'new', category: '', ip: '' })}>+ 새 제품</button>}
              </div>
              {np && (
                <div className="np-box">
                  <input className="fi" placeholder="제품명" value={np.name} autoFocus
                    onChange={e => setNp({ ...np, name: e.target.value })}
                    onKeyDown={e => { if (e.key === 'Enter') createProject(); }} />
                  <div className="dt-row">
                    <select className="fs" style={{ flex: 1 }} value={np.line} onChange={e => setNp({ ...np, line: e.target.value, category: '' })}>
                      <option value="dry">건과</option>
                      <option value="ice">빙과</option>
                      <option value="">기타</option>
                    </select>
                    <select className="fs" style={{ flex: 1 }} value={np.kind} onChange={e => setNp({ ...np, kind: e.target.value })}>
                      <option value="new">신제품</option>
                      <option value="renewal">리뉴얼</option>
                    </select>
                  </div>
                  <div className="dt-row">
                    <select className="fs" style={{ flex: 1 }} value={np.category} disabled={!PRODUCT_CAT[np.line]} onChange={e => setNp({ ...np, category: e.target.value })}>
                      <option value="">구분 선택</option>
                      {(PRODUCT_CAT[np.line] || []).map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <input className="fi" style={{ flex: 1 }} list="ip-names" placeholder="IP (NB면 비워둬요)" value={np.ip} onChange={e => setNp({ ...np, ip: e.target.value })} />
                    <button type="button" className="btn btn-sm" onClick={() => setNp(null)}>취소</button>
                    <button type="button" className="btn btn-sm btn-p" onClick={createProject}>추가</button>
                  </div>
                </div>
              )}
              <datalist id="ip-names">{ipNames.map(n => <option key={n} value={n} />)}</datalist>
              <label className="fl" style={{ marginTop: 10 }}>IP (선택)</label>
              <input className="fi" list="ip-names" value={form.ip || ''} onChange={e => set('ip', e.target.value)}
                placeholder={curProject && curProject.ip ? curProject.ip + ' (제품 정보를 따라요)' : '와블러처럼 제품이 없는 일은 여기에 IP를 적어요'} />
              <div className="fhint">제품의 구분·IP는 태스크 화면의 '제품' 버튼에서 고쳐요. 같은 제품의 파우치·볼케이스·외박스를 묶어두면 완료 현황에서 제품 1개의 리드타임으로 볼 수 있어요.</div>
            </div>
          )}

          {['pkg', 'posm', 'inhouse'].includes(form.cat) && outTasksAll.length > 0 && (
            <div className="fg">
              <label className="fl">외주 재작업 (선택)</label>
              <select className="fs" value={form.redoOf || ''} onChange={e => set('redoOf', e.target.value ? Number(e.target.value) : null)}>
                <option value="">해당 없음</option>
                {outTasksAll.map(t => <option key={t.id} value={t.id}>{t.status === 'done' ? '(완료) ' : ''}{t.name}</option>)}
              </select>
              <div className="fhint">외주 결과물이 반려돼 내가 다시 하는 경우, 원래 외주 건을 골라요. 외주 건은 돈이 나간 기록이라 지우지 말고 완료로 닫아두세요.</div>
            </div>
          )}

          {redoers.length > 0 && (
            <div className="redo-note">
              결과물 반려 → 재작업: {redoers.map(t => t.name + ' (' + ({ waiting: '대기', inprogress: '진행중', done: '완료', hold: '홀드', drop: '드롭', handoff: '외주 이관' }[t.status] || '') + ')').join(', ')}
            </div>
          )}

          {form.cat === 'outsource' && (
            <OutsourceFields
              value={order}
              onChange={setOrder}
              products={products}
              onOpenDoc={task && savedOrder && onOpenDoc ? () => { onClose(); onOpenDoc(task.id); } : null}
            />
          )}

          {TYPE_LABELS[form.cat] && (
            <div className="fg">
              <label className="fl">{TYPE_FIELD_LABEL[form.cat]}</label>
              <select className="fs" value={form.pkgType} onChange={e => set('pkgType', e.target.value)}>
                <option value="">선택 안함</option>
                {Object.entries(TYPE_LABELS[form.cat]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          )}

          <div className="two">
            <div className="fg">
              <label className="fl">요청일 · 시간(선택)</label>
              <div className="dt-row">
                <input className="fi" type="date" value={form.reqDate} onChange={e => set('reqDate', e.target.value)} />
                <input className="fi fi-time" type="time" value={form.reqTime} onChange={e => set('reqTime', e.target.value)} />
              </div>
            </div>
            <div className="fg">
              <label className="fl">기한</label>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input className="fi" type="date" value={form.dueDate} style={{ flex: 1 }}
                  onChange={e => set('dueDate', e.target.value)} disabled={form.asap} />
                <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: '#8A8A8A', cursor: 'pointer' }}>
                  <input type="checkbox" checked={form.asap}
                    onChange={e => { set('asap', e.target.checked); if (e.target.checked) set('dueDate', ''); }} />
                  ASAP
                </label>
              </div>
            </div>
          </div>

          {(effIp || cleanReviews(form.reviews).length > 0) && <ReviewControl form={form} setForm={setForm} ip={effIp} />}

          <StatusControl form={form} setForm={setForm} outTasks={(tasks || []).filter(t => t.cat === 'outsource' && t.status !== 'done' && t.id !== (task && task.id))} onOpenTask={null} />

          {form.status === 'done' && (
            <div className="fg">
              <label className="fl">완료일 (최종 데이터 이관일)</label>
              <div className="dt-row">
                <input className="fi" type="date" value={form.doneDate}
                  onChange={e => set('doneDate', e.target.value)} />
                <input className="fi fi-time" type="time" value={form.doneTime} onChange={e => set('doneTime', e.target.value)} />
                <span className="lead-chip">리드타임 {leadLabel(form)}</span>
              </div>
              <div className="fhint">리드타임은 주말·공휴일을 뺀 근무일 기준이에요. 당일에 끝난 일은 시간을 적으면 소요 시간으로 보여요.</div>
            </div>
          )}

          <div className="fg">
            <label className="fl">작업 구성 {form.items.length > 0 && <span className="it-sum">총 {itemSum}개</span>}</label>
            {form.items.length > 0 && (
              <div className="it-list">
                {form.items.map((it, i) => (
                  <div className="it-row" key={it.name}>
                    <span className="it-name">{it.name}</span>
                    <button type="button" className="ctr-btn it-btn" onClick={() => bumpItem(i, -1)}>−</button>
                    <span className="it-cnt">{it.count}</span>
                    <button type="button" className="ctr-btn it-btn" onClick={() => bumpItem(i, 1)}>+</button>
                  </div>
                ))}
              </div>
            )}
            {suggest.length > 0 && (
              <div className="it-sug">
                {suggest.map(s => <button type="button" key={s} className="chip" onClick={() => addItem(s)}>+ {s}</button>)}
              </div>
            )}
            <ItemInput onAdd={addItem} />
            <div className="fhint">한 요청에서 만든 종류와 개수예요. 누를 때마다 1개씩 늘어나요. 비워두면 1개로 세요.</div>
          </div>

          {form.cat !== 'general' && (
            <div className="two">
              <div className="fg">
                <label className="fl">제안 시안 수</label>
                <div className="ctr">
                  <button type="button" className="ctr-btn" onClick={() => set('proposalCount', Math.max(0, form.proposalCount - 1))}>−</button>
                  <div className="ctr-num">{form.proposalCount}</div>
                  <button type="button" className="ctr-btn" onClick={() => set('proposalCount', form.proposalCount + 1)}>+</button>
                  <span style={{ fontSize: 12, color: '#8A8A8A' }}>안 · 처음 제안한 시안</span>
                </div>
              </div>
              {form.cat === 'pkg' && form.items.length > 0 && (
                <div className="fg">
                  <label className="fl">최종 확정 타입</label>
                  <select className="fs" value={form.finalType} onChange={e => set('finalType', e.target.value)}>
                    <option value="">아직 미정</option>
                    {form.items.map(it => <option key={it.name} value={it.name}>{it.name}</option>)}
                  </select>
                </div>
              )}
            </div>
          )}

          <div className="fg">
            <label className="fl">수정 횟수</label>
            <div className="ctr">
              <button type="button" className="ctr-btn" onClick={() => setCtrVal(v => Math.max(0, v - 1))}>−</button>
              <div className="ctr-num">{ctrVal}</div>
              <button type="button" className="ctr-btn" onClick={() => setCtrVal(v => v + 1)}>+</button>
              <span style={{ fontSize: 12, color: '#8A8A8A' }}>회 · 수정 요청을 받을 때마다 +1</span>
            </div>
          </div>

          {form.cat !== 'general' && (
            <div className="fg">
              <label className="fl">이미지</label>
              {task ? (
                <>
                  {['final', 'mood'].map(k => {
                    const list = images.filter(i => i.task_id === task.id && i.kind === k);
                    return list.length > 0 && (
                      <div key={k} className="ti-grp">
                        <div className="ti-lbl">{k === 'final' ? '최종 디자인' : '무드보드'} {list.length}장</div>
                        <ImageGrid small images={list} comments={imageComments} projects={projects} tasks={tasks} onChanged={onReloadImages} showToast={showToast} />
                      </div>
                    );
                  })}
                  <div className="dt-row">
                    <UploadButton label="+ 최종 디자인" kind="final" taskId={task.id} projectId={form.projectId} onDone={onReloadImages} showToast={showToast} />
                    <UploadButton label="+ 무드보드" kind="mood" taskId={task.id} projectId={form.projectId} onDone={onReloadImages} showToast={showToast} />
                  </div>
                </>
              ) : (
                <div className="fhint" style={{ marginTop: 0 }}>태스크를 저장한 뒤 다시 열면 최종 디자인과 무드보드를 올릴 수 있어요.</div>
              )}
            </div>
          )}

          <div className="fg">
            <label className="fl">비고</label>
            <textarea className="fta" placeholder="진행 현황, 홀드 사유, 수정 히스토리 등..." value={form.note}
              onChange={e => set('note', e.target.value)} />
          </div>

          {form.ttype !== 'edit' && (
            <div className="ss">
              <div className="st">{isCust ? '할 일 체크리스트' : form.cat === 'outsource' ? '외주 진행 단계' : '패키지 단계 체크리스트'}</div>
              <div>
                {isCust ? (
                  custSteps.map((it, i) => (
                    <div className="si" key={i}>
                      <div className={'sc2' + (it.done ? ' on' : '')} onClick={() => togG(i)}>
                        {it.done ? <Icon name="check" size={12} stroke={2.5} /> : ''}
                      </div>
                      <span className={'sn' + (it.done ? ' done' : '')}>{it.name}</span>
                      <span onClick={() => delCS(i)} style={{ marginLeft: 'auto', cursor: 'pointer', fontSize: 14, color: '#8A8A8A', padding: '0 4px', display: 'inline-flex' }}><Icon name="x" size={14} /></span>
                    </div>
                  ))
                ) : (
                  catSteps.map((nm, i) => {
                    const obj = getStepObj(i);
                    return (
                      <div className="si" key={i} style={{ flexWrap: 'wrap', gap: 4 }}>
                        <div className={'sc2' + (obj.done ? ' on' : '')} onClick={() => togS(i)}>
                          {obj.done ? <Icon name="check" size={12} stroke={2.5} /> : ''}
                        </div>
                        <span className={'sn' + (obj.done ? ' done' : '')} style={{ minWidth: 120 }}>{i + 1}. {nm}</span>
                        <div className="step-dates">
                          {(obj.dates || []).map((d, di) => (
                            <span key={di} className="step-date-tag" onClick={() => removeStepDate(i, di)}>{d} <Icon name="x" size={10} /></span>
                          ))}
                          <button className="step-add-date" onClick={() => addStepDate(i)}>+ 날짜</button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              {isCust && (
                <div id="cl-add" style={{ display: 'block', marginTop: 8 }}>
                  <CustomStepInput onAdd={addCStep} />
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mft">
          {task && <button className="btn" style={{ display: 'inline-flex', marginRight: 'auto', color: '#E24B4A', borderColor: '#F09595' }} onClick={delTask}>삭제</button>}
          {task && <button className="btn" onClick={copyTask}>복사</button>}
          <button className="btn" onClick={onClose}>취소</button>
          <button className="btn btn-p" onClick={save}>저장</button>
        </div>
      </div>
    </div>
  );
}

function ItemInput({ onAdd }) {
  const [val, setVal] = useState('');
  const add = () => { onAdd(val); setVal(''); };
  return (
    <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
      <input className="fi" placeholder="목록에 없으면 직접 입력" value={val}
        style={{ flex: 1, fontSize: 12, padding: '6px 8px' }}
        onChange={e => setVal(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
      <button type="button" className="btn btn-sm" onClick={add}>추가</button>
    </div>
  );
}

function CustomStepInput({ onAdd }) {
  const [val, setVal] = useState('');
  return (
    <div style={{ display: 'flex', gap: 6 }}>
      <input className="fi" placeholder="할 일 입력 후 Enter" value={val}
        style={{ flex: 1, fontSize: 12, padding: '6px 8px' }}
        onChange={e => setVal(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') { onAdd(val.trim()); setVal(''); } }} />
      <button className="btn btn-sm" onClick={() => { onAdd(val.trim()); setVal(''); }}>추가</button>
    </div>
  );
}

const fmtMD = d => (d ? d.slice(5).replace('-', '.') : '');

// IP 감수: 맡긴 날과 회신 받은 날을 남기면 감수에 며칠 걸렸는지 계산한다.
// 감수를 맡기면 ASAP은 풀리고, 목록에는 '감수 중'으로 보인다.
function ReviewControl({ form, setForm, ip }) {
  const [pending, setPending] = useState(null); // { type: 'send'|'reply', date, note, result }
  const rs = cleanReviews(form.reviews);
  const open = rs.find(r => !r.result && !r.done);

  function confirm() {
    if (!pending) return;
    const date = pending.date || today();
    setForm(f => {
      const list = cleanReviews(f.reviews);
      if (pending.type === 'send') return { ...f, reviews: [...list, { sent: date, done: '', result: '', note: (pending.note || '').trim() }] };
      const i = list.findIndex(r => !r.result && !r.done);
      if (i < 0) return f;
      return { ...f, reviews: list.map((r, k) => (k === i ? { ...r, done: date < r.sent ? r.sent : date, result: pending.result } : r)) };
    });
    setPending(null);
  }
  const remove = i => setForm(f => ({ ...f, reviews: cleanReviews(f.reviews).filter((_, k) => k !== i) }));

  return (
    <div className="rv-box">
      <div className="rv-hd">감수 {ip && <span className="tk-ip">{ip}</span>}</div>
      <div className="rv-hint">IP가 있는 제품은 IP사 감수를 거쳐요. ASAP은 감수에 맡기기 전까지만 적용되고, 맡기면 목록에서 '감수 중'으로 바뀌어요.</div>
      {rs.map((r, i) => {
        const closed = r.result || r.done;
        const n = reviewDays(r);
        return (
          <div key={r.sent + i} className="rv-row">
            <span className="rv-n">{i + 1}차</span>
            <span className="rv-m">
              {fmtMD(r.sent)} 맡김{closed ? ' → ' + (r.done ? fmtMD(r.done) : '?') + ' 회신' : ''}
              {r.note && <small>{r.note}</small>}
            </span>
            <span className={'rv-s ' + (closed ? (r.result === '통과' ? 'ok' : 'fix') : 'wait')}>
              {closed ? r.result + (n !== null ? ' · ' + n + '일' : '') : '감수 중 ' + (n ? n + '일째' : '오늘')}
            </span>
            <button type="button" className="rv-x" onClick={() => remove(i)} aria-label="감수 기록 삭제">×</button>
          </div>
        );
      })}
      {pending ? (
        <div className="rv-form">
          <input className="fi" type="date" value={pending.date} onChange={e => setPending(v => ({ ...v, date: e.target.value }))} aria-label="날짜" />
          {pending.type === 'send' ? (
            <input className="fi" style={{ flex: 2 }} placeholder="예: 3차안 AI 파일" value={pending.note} onChange={e => setPending(v => ({ ...v, note: e.target.value }))} />
          ) : (
            <div className="lb-seg">
              {['통과', '수정요청'].map(k => (
                <button type="button" key={k} className={pending.result === k ? 'on' : ''} onClick={() => setPending(v => ({ ...v, result: k }))}>{k === '수정요청' ? '수정 요청' : k}</button>
              ))}
            </div>
          )}
          <button type="button" className="btn btn-sm" onClick={() => setPending(null)}>취소</button>
          <button type="button" className="btn btn-sm btn-p" onClick={confirm}>{pending.type === 'send' ? '맡김' : '회신 기록'}</button>
        </div>
      ) : (
        <div className="rv-form">
          {open
            ? <button type="button" className="btn btn-sm btn-p" onClick={() => setPending({ type: 'reply', date: today(), result: '통과' })}>감수 회신 받음</button>
            : <button type="button" className="btn btn-sm btn-p" onClick={() => setPending({ type: 'send', date: today(), note: '' })}>감수 맡기기</button>}
        </div>
      )}
    </div>
  );
}

const PAUSE_L = { hold: '홀드', drop: '드롭', handoff: '외주 이관' };

// 상태 바꾸기: 대기·진행중·완료는 바로, 홀드·드롭은 날짜와 사유를 남기고, 멈춘 일은 재개
function StatusControl({ form, setForm, outTasks = [], onOpenTask }) {
  const [pending, setPending] = useState(null); // { type, date, reason } | { type: 'resume', date }
  const paused = form.status === 'hold' || form.status === 'drop' || form.status === 'handoff';
  const op = openPause(form);
  const pauses = cleanPauses(form.pauses);
  const pausedN = pausedWorkdays(form, form.status === 'done' ? form.doneDate : '');
  const el = form.status !== 'done' ? elapsedDays(form) : null;

  function setPlain(st) {
    setPending(null);
    setForm(f => ({ ...f, status: st, doneDate: st === 'done' && !f.doneDate ? today() : f.doneDate }));
  }
  function confirm() {
    if (!pending) return;
    const date = pending.date || today();
    if (pending.type === 'resume') {
      setForm(f => ({
        ...f,
        status: 'inprogress',
        // 외주로 넘겼던 일을 다시 맡으면 외주 재작업으로 연결해 둔다
        redoOf: f.redoOf || (op && op.type === 'handoff' && op.ref ? op.ref : null),
        pauses: cleanPauses(f.pauses).map(p => (p === op || (op && p.from === op.from && !p.to) ? { ...p, to: date } : p)),
      }));
    } else {
      setForm(f => {
        // 홀드 중에 드롭하면 홀드는 그날로 닫고 드롭으로 이어 간다
        const ps = cleanPauses(f.pauses).map(p => (!p.to ? { ...p, to: date } : p));
        return { ...f, status: pending.type, pauses: [...ps, { type: pending.type, from: date, to: '', reason: (pending.reason || '').trim(), ref: pending.type === 'handoff' && pending.ref ? Number(pending.ref) : null }] };
      });
    }
    setPending(null);
  }
  function removePause(i) {
    setForm(f => {
      const ps = cleanPauses(f.pauses).filter((_, idx) => idx !== i);
      const stillOpen = ps.some(p => !p.to);
      return { ...f, pauses: ps, status: !stillOpen && (f.status === 'hold' || f.status === 'drop' || f.status === 'handoff') ? 'inprogress' : f.status };
    });
  }

  return (
    <div className="fg">
      <span className="fl">상태</span>
      <div className="st-row">
        {[['waiting', '대기'], ['inprogress', '진행중'], ['done', '완료']].map(([k, l]) => (
          <button type="button" key={k} className={'pd-stat' + (form.status === k ? ' on' : '')} disabled={paused && !(form.status === 'handoff' && k === 'done')} onClick={() => setPlain(k)}>{l}</button>
        ))}
        {paused ? (
          <span className={'st-now st-' + form.status}>{PAUSE_L[form.status]} 중</span>
        ) : null}
      </div>
      <div className="st-act">
        {!paused && form.status !== 'done' && (
          <>
            <button type="button" className="btn btn-sm" onClick={() => setPending({ type: 'hold', date: today(), reason: '' })}>홀드</button>
            <button type="button" className="btn btn-sm st-hand" onClick={() => setPending({ type: 'handoff', date: today(), reason: '', ref: outTasks[0] ? outTasks[0].id : '' })}>외주 이관</button>
            <button type="button" className="btn btn-sm st-drop" onClick={() => setPending({ type: 'drop', date: today(), reason: '' })}>드롭</button>
          </>
        )}
        {form.status === 'hold' && (
          <button type="button" className="btn btn-sm st-hand" onClick={() => setPending({ type: 'handoff', date: today(), reason: '', ref: outTasks[0] ? outTasks[0].id : '' })}>외주 이관</button>
        )}
        {form.status === 'hold' && (
          <button type="button" className="btn btn-sm st-drop" onClick={() => setPending({ type: 'drop', date: today(), reason: '' })}>드롭</button>
        )}
        {paused && (
          <button type="button" className="btn btn-sm btn-p" onClick={() => setPending({ type: 'resume', date: today() })}>{form.status === 'handoff' ? '내가 다시 하기' : '재개'}</button>
        )}
      </div>

      {pending && (
        <div className="st-form">
          <div className="st-form-t">{pending.type === 'resume' ? '언제 재개했나요?' : `${PAUSE_L[pending.type]}한 날짜와 사유`}</div>
          <div className="dt-row">
            <input className="fi" type="date" value={pending.date} onChange={e => setPending(v => ({ ...v, date: e.target.value }))} aria-label="날짜" />
            {pending.type !== 'resume' && (
              <input className="fi" style={{ flex: 2 }} placeholder={pending.type === 'hold' ? '한계비용 대기 등' : pending.type === 'handoff' ? '일정상 외주로 전환 등' : '드롭 사유'} value={pending.reason}
                onChange={e => setPending(v => ({ ...v, reason: e.target.value }))} aria-label="사유" />
            )}
          </div>
          {pending.type === 'handoff' && (
            <select className="fs" style={{ marginTop: 8 }} value={pending.ref || ''} onChange={e => setPending(v => ({ ...v, ref: e.target.value }))} aria-label="연결할 외주 태스크">
              <option value="">연결할 외주 태스크 (선택)</option>
              {outTasks.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          )}
          <div className="pd-actions">
            <button type="button" className="btn btn-sm" onClick={() => setPending(null)}>취소</button>
            <button type="button" className="btn btn-sm btn-p" onClick={confirm}>{pending.type === 'resume' ? '재개' : PAUSE_L[pending.type]}</button>
          </div>
        </div>
      )}

      {(el !== null || pausedN > 0) && (
        <div className="fhint">
          {el !== null && <>경과 {el === 0 ? '당일' : el + '일'}</>}
          {pausedN > 0 && <> (멈춘 {pausedN}일 제외)</>}
          {' · 근무일 기준'}
        </div>
      )}

      {pauses.length > 0 && (
        <ul className="st-hist">
          {pauses.map((p, i) => (
            <li key={i}>
              <span className={'st-tag st-' + p.type}>{PAUSE_L[p.type]}</span>
              <span className="st-d">{p.from.slice(5).replace('-', '.')} → {p.to ? p.to.slice(5).replace('-', '.') + ' 재개' : '지금까지'}</span>
              {p.ref && (() => { const r = (tasks || []).find(x => x.id === p.ref); return r ? <span className="st-r">→ {r.name}</span> : null; })()}
              {p.reason && <span className="st-r">{p.reason}</span>}
              <button type="button" className="pd-x" onClick={() => removePause(i)} aria-label="기록 삭제"><Icon name="x" size={13} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
