import React, { useState } from 'react';
import Icon from './Icon';
import { api } from '../utils/helpers';
import { PRODUCT_CAT } from '../utils/constants';

const GROUPS = [['ice', '빙과'], ['dry', '건과'], ['', '기타']];
const ST = [['active', '진행'], ['hold', '보류'], ['done', '완료']];

// 제품 정보(건과/빙과·구분·IP·상태)는 여기서만 고친다. 바꾸면 바로 저장된다.
export default function ProjectsModal({ projects, onReload, onClose, showToast }) {
  const [ipDraft, setIpDraft] = useState({});
  const [showClosed, setShowClosed] = useState(false);
  const ipNames = [...new Set(projects.map(p => p.ip).filter(Boolean))].sort();

  async function patch(p, body) {
    try {
      await api('projects?id=eq.' + p.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(body) });
      await onReload();
    } catch (e) { showToast('저장 실패: ' + e.message, true); }
  }
  function saveIp(p) {
    const v = ipDraft[p.id];
    if (v === undefined || v.trim() === (p.ip || '')) return;
    patch(p, { ip: v.trim() });
  }

  const byCat = (a, b) => (a.category || '힣').localeCompare(b.category || '힣') || a.name.localeCompare(b.name);
  const open = p => (p.status || 'active') === 'active';
  const missing = projects.filter(p => open(p) && p.line && !p.category).length;

  return (
    <div className="ovl" style={{ display: 'flex' }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal modal-lg" onClick={e => e.stopPropagation()}>
        <div className="mhd">
          <div>
            <div className="mhd-t">제품 정보</div>
            <div className="mhd-s">고르면 바로 저장돼요. IP가 비어 있으면 NB{missing > 0 ? ' · 구분 빠진 제품 ' + missing + '개' : ''}</div>
          </div>
          <button className="xbtn" onClick={onClose} aria-label="닫기"><Icon name="x" size={20} /></button>
        </div>
        <div className="mbd">
          <datalist id="pm-ip">{ipNames.map(n => <option key={n} value={n} />)}</datalist>
          {GROUPS.map(([line, label]) => {
            const list = projects.filter(p => (p.line || '') === line && (showClosed || open(p))).sort(byCat);
            if (!list.length) return null;
            return (
              <div key={label} className="pm-g">
                <div className="pm-gt">{label} <small>{list.length}</small></div>
                {list.map(p => (
                  <div key={p.id} className={'pm-row' + (open(p) ? '' : ' closed')}>
                    <div className="pm-name">{p.name}</div>
                    <div className="pm-f">
                      <select className={'fs' + (p.line && !p.category ? ' pm-miss' : '')} value={p.category || ''} disabled={!PRODUCT_CAT[p.line]}
                        onChange={e => patch(p, { category: e.target.value })}>
                        <option value="">구분</option>
                        {(PRODUCT_CAT[p.line] || []).map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                      <input className="fi" list="pm-ip" placeholder="NB"
                        value={ipDraft[p.id] !== undefined ? ipDraft[p.id] : (p.ip || '')}
                        onChange={e => setIpDraft(d => ({ ...d, [p.id]: e.target.value }))}
                        onBlur={() => saveIp(p)} onKeyDown={e => { if (e.key === 'Enter') e.target.blur(); }} />
                      <select className="fs" value={p.line || ''} onChange={e => patch(p, { line: e.target.value, category: '' })}>
                        <option value="ice">빙과</option>
                        <option value="dry">건과</option>
                        <option value="">기타</option>
                      </select>
                      <select className="fs" value={p.status || 'active'} onChange={e => patch(p, { status: e.target.value })}>
                        {ST.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
          <button type="button" className="btn btn-sm" style={{ marginTop: 8 }} onClick={() => setShowClosed(v => !v)}>
            {showClosed ? '보류·완료 숨기기' : '보류·완료도 보기'}
          </button>
        </div>
      </div>
    </div>
  );
}
