import {tableSqlName} from './model.js';
// Local, deterministic sample data. These helpers only produce SQL; they never execute it.
export const quoteName=(name,dialect)=>dialect==='mysql'?'`'+name.replaceAll('`','``')+'`':'"'+name.replaceAll('"','""')+'"';
export const quoteText=value=>"'"+String(value).replaceAll("'","''")+"'";
export const sqlType=(type,dialect)=>dialect==='db2'?type.trim().toUpperCase().replace(/^TEXT$/,'CLOB').replace(/^DATETIME$/,'TIMESTAMP').replace(/^INT$/,'INTEGER').replace(/^NUMERIC/,'DECIMAL'):type;
export const typeInfo=column=>{const type=column.type.trim().toUpperCase();const base=type.match(/^[A-Z]+(?:\s+PRECISION)?/)?.[0]||type;const sizes=type.match(/\((\d+)(?:\s*,\s*(\d+))?\)/);return {base,length:sizes?Number(sizes[1]):null,scale:sizes?.[2]?Number(sizes[2]):0};};
const integerTypes=['SMALLINT','INTEGER','INT','BIGINT','TINYINT'];
const numberTypes=[...integerTypes,'DECIMAL','NUMERIC','REAL','FLOAT','DOUBLE','DOUBLE PRECISION','DECFLOAT'];
const textTypes=['CHAR','VARCHAR','NCHAR','NVARCHAR','GRAPHIC','VARGRAPHIC','TEXT','CLOB','DBCLOB'];
export const defaultValue={sqlDefault:true};
export function sampleValue(column,sequence) {
  const {base,length,scale}=typeInfo(column);
  if(integerTypes.includes(base))return String(sequence);
  if(['DECIMAL','NUMERIC'].includes(base)) {const digits=String(sequence).padStart(scale+1,'0');return scale?digits.slice(0,-scale)+'.'+digits.slice(-scale):digits;}
  if(numberTypes.includes(base))return String(sequence);
  if(['BOOLEAN','BOOL'].includes(base))return sequence%2===1;
  const day=new Date(Date.UTC(2020,0,1)+((sequence-1)%36525)*86400000).toISOString().slice(0,10);
  if(base==='DATE')return day;
  if(['DATETIME','TIMESTAMP'].includes(base))return day+' 12:00:00';
  if(base==='TIME')return '12:00:00';
  if(['BLOB','BINARY','VARBINARY'].includes(base))return sequence.toString(16).padStart(2,'0').replace(/^(.*)$/,v=>v.length%2?'0'+v:v);
  if(base==='XML')return `<sample id="${sequence}"/>`;
  if(textTypes.includes(base)) {
    const suffix=sequence.toString(36),prefix=column.name.replace(/[^a-zA-Z0-9_]/g,'').slice(0,20)||'sample';
    return length?prefix.slice(0,Math.max(0,length-suffix.length-1))+(length>suffix.length?'_':'')+suffix.slice(-length):`${prefix}_${suffix}`;
  }
  throw Error(`${column.name}: 자동 생성이 지원되지 않는 타입입니다 (${column.type}).`);
}
export function valueSql(column,value,dialect) {
  const {base,length,scale}=typeInfo(column),label=column.name;
  if(value?.sqlDefault){if(!column.default&&!column.nullable&&!column.ai)throw Error(`${label}: DEFAULT 값이 없는 NOT NULL 컬럼입니다.`);return 'DEFAULT';}
  if(value==null){if(column.pk||!column.nullable)throw Error(`${label}: NULL을 허용하지 않습니다.`);return 'NULL';}
  if(numberTypes.includes(base)) {
    const text=String(value).trim();
    if(!/^[+-]?\d+(?:\.\d+)?$/.test(text))throw Error(`${label}: 숫자를 입력하세요.`);
    if(integerTypes.includes(base)) {
      if(text.includes('.'))throw Error(`${label}: 정수가 필요합니다.`);
      const n=BigInt(text),bits=base==='BIGINT'?64:base==='SMALLINT'?16:base==='TINYINT'?8:32;
      if(n<-(1n<<BigInt(bits-1))||n>(1n<<BigInt(bits-1))-1n)throw Error(`${label}: ${base} 범위를 초과했습니다.`);
    }
    if(['DECIMAL','NUMERIC'].includes(base)&&length!=null){const parts=text.replace(/^[+-]/,'').split('.');const integers=parts[0].replace(/^0+/,'').length;if(integers>length-scale||(parts[1]?.length||0)>scale)throw Error(`${label}: ${column.type} 자리수를 초과했습니다.`);}
    return text;
  }
  if(['BOOLEAN','BOOL'].includes(base)){const text=String(value).toLowerCase();if(!['true','false','1','0'].includes(text))throw Error(`${label}: TRUE/FALSE 또는 1/0을 입력하세요.`);const yes=['true','1'].includes(text);return dialect==='sqlite'||dialect==='mysql'?(yes?'1':'0'):(yes?'TRUE':'FALSE');}
  const text=String(value);
  if(textTypes.includes(base)){if(length!=null&&Array.from(text).length>length)throw Error(`${label}: 문자열 길이가 ${length}자를 초과했습니다.`);return quoteText(text);}
  if(['BLOB','BINARY','VARBINARY'].includes(base)){if(!/^(?:[a-fA-F0-9]{2})*$/.test(text))throw Error(`${label}: 짝수 자리의 16진수를 입력하세요.`);return dialect==='postgres'?`decode(${quoteText(text)}, 'hex')`:`X'${text}'`;}
  if(['DATE','TIME','TIMESTAMP','DATETIME'].includes(base)) {
    const pattern=base==='DATE'?/^\d{4}-\d{2}-\d{2}$/:base==='TIME'?/^\d{2}:\d{2}:\d{2}$/:/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d{1,12})?$/;
    if(!pattern.test(text))throw Error(`${label}: 날짜는 YYYY-MM-DD, 일시는 YYYY-MM-DD HH:mm:ss 형식으로 입력하세요.`);
    if(base!=='TIME'){const date=text.slice(0,10);const parsed=new Date(date+'T00:00:00Z');if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date)throw Error(`${label}: 유효하지 않은 날짜입니다.`);}
    const time=base==='TIME'?text:text.slice(11);if(base!=='DATE'&&(Number(time.slice(0,2))>23||Number(time.slice(3,5))>59||Number(time.slice(6,8))>59))throw Error(`${label}: 유효하지 않은 시간입니다.`);
    return dialect==='db2'?`${base==='DATETIME'?'TIMESTAMP':base}(${quoteText(text.replace('T',' '))})`:quoteText(text.replace('T',' '));
  }
  if(base==='XML')return dialect==='db2'?`XMLPARSE(DOCUMENT ${quoteText(text)})`:quoteText(text);
  throw Error(`${label}: INSERT 변환이 지원되지 않는 타입입니다 (${column.type}).`);
}
export function insertSql(document,table,columns,rows) {
  const q=name=>quoteName(name,document.dialect);const constraints=table.columns.filter(c=>c.pk||c.unique).map(c=>[c]);
  if(table.columns.some(c=>c.pk))constraints.push(table.columns.filter(c=>c.pk));
  constraints.push(...table.indexes.filter(ix=>ix.unique).map(ix=>ix.columns.map(id=>table.columns.find(c=>c.id===id)).filter(Boolean)));
  const seen=constraints.map(()=>new Set());
  const statements=rows.map((row,index)=>{
    let values;try{values=columns.map(c=>valueSql(c,row[c.id],document.dialect));}catch(e){throw Error(`${index+1}행: ${e.message}`);}
    // A composite PK is checked as a group, never as individual unique columns.
    constraints.forEach((keys,i)=>{if(!keys.length||keys.some(c=>!columns.includes(c)||row[c.id]==null||row[c.id]?.sqlDefault)||keys.length===1&&keys[0].pk&&table.columns.filter(c=>c.pk).length>1&&!keys[0].unique)return;
      const key=JSON.stringify(keys.map(c=>{const value=values[columns.indexOf(c)];if(!numberTypes.includes(typeInfo(c).base))return value;const parts=value.split('.');let coefficient=BigInt(parts.join('')),scale=parts[1]?.length||0;while(scale&&coefficient%10n===0n){coefficient/=10n;scale--;}return coefficient.toString()+'e-'+scale;}));if(seen[i].has(key))throw Error(`${index+1}행: ${keys.map(c=>c.name).join(', ')} 키 값이 중복됩니다.`);seen[i].add(key);});
    const included=columns.map((c,i)=>({column:c,value:values[i]})).filter(c=>c.value!=='DEFAULT');
    if(!included.length)return document.dialect==='mysql'?`INSERT INTO ${tableSqlName(table,q)} () VALUES ();`:document.dialect==='db2'?`INSERT INTO ${tableSqlName(table,q)} (${q(table.columns[0].name)}) VALUES (DEFAULT);`:`INSERT INTO ${tableSqlName(table,q)} DEFAULT VALUES;`;
    return `INSERT INTO ${tableSqlName(table,q)} (${included.map(c=>q(c.column.name)).join(', ')})\nVALUES (${included.map(c=>c.value).join(', ')});`;
  });
  return statements.join('\n\n');
}
export function generateTestData(document,tableId,{count=1000,start=1,includeIdentity=false,rules={}}={}) {
  const table=document.tables.find(t=>t.id===tableId);if(!table)throw Error('테이블을 찾을 수 없습니다.');
  count=Number(count);start=Number(start);
  if(!Number.isSafeInteger(count)||count<1||count>10000)throw Error('행 수는 1~10000 사이의 정수여야 합니다.');
  if(!Number.isSafeInteger(start)||start<1||!Number.isSafeInteger(start+count))throw Error('시작 번호는 유효한 양의 정수여야 합니다.');
  if(!table.columns.length)throw Error('컬럼이 없는 테이블입니다.');
  const columns=table.columns.filter(c=>includeIdentity||!c.ai);
  if(count*Math.max(1,columns.length)>100000)throw Error('한 번에 100000개 셀까지 생성할 수 있습니다.');
  const rows=Array.from({length:count},(_,i)=>Object.fromEntries(columns.map(c=>{const rule=rules[c.id]||{mode:'auto'};return [c.id,rule.mode==='null'?null:rule.mode==='default'?defaultValue:rule.mode==='fixed'?rule.value:sampleValue(c,start+i)];})));
  let text=insertSql(document,table,columns,rows);
  const foreignKeys=document.relations.filter(r=>r.target===table.id);
  const warnings=foreignKeys.length?['FK 컬럼의 값과 실제 부모 테이블의 키를 확인하세요. 부모 데이터는 자동 생성하지 않습니다.']:[];
  text=`-- ${table.name.replaceAll('\n',' ')} · ${document.dialect.toUpperCase()} · ${count}행 테스트 데이터\n`+(warnings.length?'-- '+warnings[0]+'\n':'')+'\n'+text;
  if(text.length>5000000)throw Error('생성 SQL이 너무 큽니다. 행 수를 줄이세요.');
  return {text,rows,columns,warnings};
}

export function favoriteSql(document, tableId) {
  const table = document.tables.find(t => t.id === tableId);
  if (!table?.columns.length) throw Error('컬럼이 있는 테이블을 선택하세요.');

  const dialect = document.dialect;
  const quote = name => quoteName(name, dialect);
  const name = tableSqlName(table, quote);
  const columns = table.columns.map(c => quote(c.name));
  const keys = table.columns.filter(c => c.pk);
  const order = keys.length ? '\nORDER BY ' + keys.map(c => quote(c.name)).join(', ') : '';
  const limit = dialect === 'db2' ? 'FETCH FIRST 100 ROWS ONLY' : 'LIMIT 100';
  const item = (id, title, text) => ({id, title, text});
  const template = sql => [
    '-- 템플릿: ?를 실제 값으로 바꾸거나 바인딩한 뒤 주석을 해제하세요.',
    ...sql.split('\n').map(line => line ? '-- ' + line : ''),
  ].join('\n');

  const select = `SELECT ${columns.join(', ')}\nFROM ${name}${order}\n${limit};\n\nSELECT COUNT(*) AS ROW_COUNT\nFROM ${name};`;

  const joins = [];
  for (const relation of document.relations) {
    const outgoing = relation.source === table.id;
    if (!outgoing && relation.target !== table.id) continue;
    const other = document.tables.find(t => t.id === (outgoing ? relation.target : relation.source));
    const ownColumn = table.columns.find(c => c.id === (outgoing ? relation.sourceColumn : relation.targetColumn));
    const otherColumn = other?.columns.find(c => c.id === (outgoing ? relation.targetColumn : relation.sourceColumn));
    if (!ownColumn || !otherColumn) continue;
    joins.push(`SELECT a.*, b.${quote(otherColumn.name)} AS JOIN_KEY\nFROM ${name} a\nJOIN ${tableSqlName(other, quote)} b\n  ON a.${quote(ownColumn.name)} = b.${quote(otherColumn.name)}\n${limit};`);
  }

  const group = table.columns.find(c => !c.pk && [
    ...integerTypes, 'DECIMAL', 'NUMERIC', 'CHAR', 'VARCHAR', 'NCHAR', 'NVARCHAR',
    'GRAPHIC', 'VARGRAPHIC', 'DATE', 'TIME', 'TIMESTAMP',
  ].includes(typeInfo(c).base));
  const groupBy = group ? `SELECT ${quote(group.name)}, COUNT(*) AS ROW_COUNT\nFROM ${name}\nGROUP BY ${quote(group.name)}\n${limit};`
    : '-- GROUP BY에 사용할 일반 숫자·문자·날짜 컬럼이 없습니다.';

  const insertable = table.columns.filter(c => !c.ai);
  const required = insertable.filter(c => c.pk || (!c.nullable && !c.default?.trim()));
  const insertColumns = required.length ? required : insertable.slice(0, 1);
  const insert = insertColumns.length
    ? `INSERT INTO ${name} (${insertColumns.map(c => quote(c.name)).join(', ')})\nVALUES (${insertColumns.map(() => '?').join(', ')});`
    : dialect === 'db2' ? `INSERT INTO ${name} (${columns[0]}) VALUES (DEFAULT);`
    : dialect === 'mysql' ? `INSERT INTO ${name} () VALUES ();`
    : `INSERT INTO ${name} DEFAULT VALUES;`;

  const writable = table.columns.find(c => !c.pk && !c.ai);
  const where = keys.map(c => `${quote(c.name)} = ?`).join(' AND ');
  const changes = keys.length ? template([
    writable ? `UPDATE ${name}\nSET ${quote(writable.name)} = ?\nWHERE ${where};` : '',
    `DELETE FROM ${name}\nWHERE ${where};`,
  ].filter(Boolean).join('\n\n')) : '-- PK가 없어 UPDATE / DELETE 예시를 만들지 않았습니다.';

  return [
    item('select', '기본 SELECT', select),
    item('join', 'JOIN 조회', joins.join('\n\n') || '-- 유효한 ERD 관계가 없어 JOIN 예시를 만들지 않았습니다.'),
    item('analysis', 'GROUP BY', groupBy),
    item('insert', 'INSERT 템플릿', template(insert)),
    item('update', 'UPDATE / DELETE 템플릿', changes),
  ];
}
