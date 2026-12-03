import React,{useMemo,useState} from 'react';
import {Copy,Download,RefreshCw} from 'lucide-react';
import {favoriteSql} from './table-sql';
export default function FavoriteSqlDialog({doc,tableId,download,setStatus}) {
  const table=doc.tables.find(t=>t.id===tableId),[active,setActive]=useState('select'),[edited,setEdited]=useState({}),[error,setError]=useState('');
  const generated=useMemo(()=>{try{return {items:favoriteSql(doc,tableId)};}catch(e){return {items:[],error:e.message};}},[doc,tableId]);
  const item=generated.items.find(i=>i.id===active),text=item?(edited[item.id]??item.text):'';
  const all=generated.items.map(i=>`-- ${i.title}\n${edited[i.id]??i.text}`).join('\n\n');
  const copy=async value=>{try{await navigator.clipboard.writeText(value);setStatus('SQL 예시 복사 완료');}catch{setError('SQL을 선택하여 직접 복사하세요.');}};
  return <div className="favorite-sql-dialog"><p><strong>{table.name}</strong> · {doc.dialect.toUpperCase()} · 테이블정의서 기준 SQL 예시</p><p className="hint">조회 예시는 바로 복사할 수 있습니다. 데이터 변경 예시는 주석으로 제공하며, 실제 값과 조건을 확인한 뒤 사용하세요.</p>
    {generated.error&&<p role="alert" className="errors">{generated.error}</p>}{error&&<p role="alert" className="errors">{error}</p>}
    <div className="sql-example-tabs">{generated.items.map(i=><button key={i.id} className={active===i.id?'active':''} onClick={()=>setActive(i.id)}>{i.title}</button>)}</div>
    {item&&<><div className="sql-example-heading"><strong>{item.title}</strong><button onClick={()=>setEdited(previous=>{const next={...previous};delete next[item.id];return next;})}><RefreshCw size={14}/> 예시 초기화</button></div><textarea className="sql-output" aria-label="즐겨쓰는 SQL 예시" value={text} spellCheck={false} onChange={e=>setEdited({...edited,[item.id]:e.target.value})}/><div className="modal-actions"><button onClick={()=>copy(text)}><Copy size={15}/> 현재 예시 복사</button><button onClick={()=>copy(all)}><Copy size={15}/> 전체 복사</button><button onClick={()=>download(`${table.name}.${doc.dialect}.examples.sql`,all,'text/plain')}><Download size={15}/> 전체 SQL 다운로드</button></div></>}
  </div>;
}
