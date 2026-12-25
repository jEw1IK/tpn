import {Fragment} from 'react';
import {feedingHours} from '@/lib/directory';
import {canFortify,fm85Fits,fm85Label,fm85Portions,fm85ProteinMg,numeric,type Fm85Result,type Inputs} from '@/lib/tpn';
import {dot,ru} from './fields';

type Row=Pick<Inputs,'formulaId'|'feeds'|'fm85'>;
type Props={row:Row;index:number;change:(patch:Partial<Row>)=>void;bad:boolean;result:Fm85Result|null;issue?:string;timed?:boolean};

const portions=fm85Portions.slice(1);
const patterns=[
 {label:'Во все',match:()=>true},
 {label:'09 · 15 · 21 · 03',match:(i:number)=>i%2===0},
 {label:'12 · 18 · 00 · 06',match:(i:number)=>i%2===1},
];

export function FeedGrid({row,index,change,bad,result,issue,timed=true}:Props){
 const {feeds,formulaId}=row;
 const milk=timed&&canFortify(formulaId);
 const doses=Array.isArray(row.fm85)?row.fm85:[];
 const name=index?'Смесь '+(index+1)+', ':'';
 const ids=feedingHours.map((_,i)=>i);
 const active=ids.filter(i=>(numeric(feeds[i])??0)>0);
 const reset=()=>change({fm85:undefined});
 function setDose(i:number,n:number){
  const next=ids.map(j=>j===i?n:doses[j]??0);
  change({fm85:next.some(Boolean)?next:undefined});
 }
 return <div className="feed-schedule">
  {milk&&<div className="fm-title">
   <div><strong>PreNAN FM 85</strong><span>Доля пакетика 1 г · белок 35,5 г/100 г</span></div>
   {(issue||result)&&<button type="button" onClick={reset}>Убрать FM 85</button>}
  </div>}
  <div className={'feeds'+(milk?' milk-feeds':'')} role="group" aria-label={name+'Объёмы по кормлениям'}>
   {feedingHours.map((hour,i)=>{
    const dose=doses[i]??0;
    const valid=fm85Fits(feeds[i],dose);
    const enabled=!!dose||fm85Fits(feeds[i],0.25);
    return <Fragment key={hour}>
     {i%4===0&&<div className={'feed-key'+(i?' repeat':'')} aria-hidden="true">
      <span>Время</span><span>мл</span>{milk&&<span>FM 85</span>}
     </div>}
     <div className="feed-slot">
      <label className={'cell'+(bad?' bad':'')}>
       <span>{hour}</span>
       <input className={(feeds[i]?.length??0)>4?'long-volume':undefined} inputMode="decimal" autoComplete="off" value={ru(feeds[i]??'')} aria-label={index?name+'кормление '+hour:'Кормление '+hour}
        onChange={e=>{const next=[...feeds];while(next.length<8)next.push('');next[i]=dot(e.target.value);change({feeds:next});}}/>
      </label>
      {milk&&<div className="fm-choice"><select className={'fm-dose'+(dose?' used':'')} value={dose} disabled={!enabled}
       aria-invalid={!valid} aria-label={name+'FM 85, '+hour+', доля пакетика'}
       title={enabled?'FM 85 · '+hour:'Проверьте объём молока для FM 85'}
       onChange={e=>setDose(i,Number(e.target.value))}>
        <option value="0">—</option>
        {portions.map(n=><option key={n} value={n} disabled={!fm85Fits(feeds[i],n)}>{fm85Label(n)}</option>)}
      </select></div>}
     </div>
    </Fragment>
   })}
  </div>
  {issue&&<p role="alert" className="fm-error">{issue} {!milk&&<button type="button" onClick={reset}>Убрать FM 85</button>}</p>}
  {milk&&<div className="fm-info">
   <div className="fm-amount" aria-live="polite">
    <strong>Белок из FM 85</strong>
    {result&&<span><b>+{fm85ProteinMg(result.sachets)} мг</b> за сутки</span>}
   </div>
   <div className="fm-portions" aria-label="Белок на долю пакетика">
    {portions.map(n=><span key={n}><b>{fm85Label(n)}</b> <span>+{fm85ProteinMg(n)} мг</span></span>)}
   </div>
   <p className="fm-note">«—» означает без добавки.<br/>Максимум 1 г на 25 мл молока.</p>
   {active.length>1&&<details>
    <summary>Заполнить через одно или во все кормления</summary>
    <p>Замена всей строки FM 85. Учитываются только часы с молоком.</p>
    {patterns.map(({label,match})=>{
     const picks=active.filter(match);
     if(!picks.length)return null;
     return <div className="fm-pattern" key={label}>
      <span>{label}</span>{portions.map(n=><button type="button" key={n}
       aria-label={name+'FM 85, '+label+', '+fm85Label(n)+' пакетика'}
       disabled={!picks.every(i=>fm85Fits(feeds[i],n))}
       onClick={()=>change({fm85:ids.map(i=>picks.includes(i)?n:0)})}>{fm85Label(n)}</button>)}
     </div>
    })}
   </details>}
   <details>
    <summary>Состав и расчёт</summary>
    <p>Для упаковки 1 г с белком 35,5 г на 100 г порошка. Доля указана по массе пакетика. Максимум 1 г на 25 мл грудного молока. При меньшем объёме доступны только подходящие доли.</p>
    <p>Белок, жиры, углеводы и энергия добавляются к молоку без промежуточного округления. Объём жидкости берётся по введённым миллилитрам молока. Остаток открытого пакетика не хранить.</p>
   </details>
  </div>}
  {['moloko-20ml-prenan-fm85','moloko-25ml-prenan-fm85'].includes(formulaId)&&
   <p className="hint">В этом составе FM 85 уже учтён. Для выбора долей по часам выберите грудное молоко без обогатителя.</p>}
 </div>;
}
