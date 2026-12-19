'use client';

import {routeShort} from '@/lib/directory';
import {clock,drugs,fluidExcessMl,numeric,type Inputs,type Result} from '@/lib/tpn';
import {formatNumber as f,formatConcentration} from '@/lib/format';
import {ru} from './fields';

/** Стеклянный «чек» справа: что получилось, построчно, как видит сестра. rs — расчёт без препаратов, у которых ещё нет дозы. */
export function SidePanel({p,r,rs,pending,aaName,fatName,headerIssues}:{p:Inputs;r:Result;rs:Result;pending:string[];aaName:string;fatName:string;headerIssues:string[]}){
 const v=(x:number|null|undefined,d=1)=>f(rs.valid?x:null,d);
 const e=rs.electrolytes;const high=rs.valid&&rs.mainLinePercent!==null&&rs.mainLinePercent>12.5;
 const en=rs.enteralNutrition;const kg=rs.kg;
 const lowName=p.lowSolution==='water'?'воды':p.lowSolution==='nacl'?'NaCl 0,9 %':'глюкозы '+ru(p.lowGlucose)+' %';
 const rows:[string,string,string,string?][]=[
  ['Глюкоза '+v(rs.glucosePercent,2)+' %',v(rs.mixVolume,2)+' мл',v(rs.glucoseGrams,2)+' г'],
  ['  из '+lowName+' + глюкозы '+ru(p.highGlucose)+' %',v(rs.lowMl,1)+' + '+v(rs.highMl,1),'в/в '+v(rs.girIv,1)+' из '+v(rs.girTotal,1)+' мг/кг/мин','dim'],
  ['Ca глюконат 10 %',v(rs.caMl,1)+' мл',f(rs.calciumMmolPerKg,2)+' ммоль/кг'],
  ['MgSO₄ 25 %',v(e.mgMl,1)+' мл',''],['KCl 4 %',v(e.kclMl,1)+' мл',''],['NaCl 0,9 %',v(e.nacl09Ml,1)+' мл',''],
  ['NaCl 10 %',v(e.nacl10Ml,1)+' мл',''],
  ['Аддамель Н',v(e.addamelMl,1)+' мл',''],['Дипептивен',v(e.dipeptivenMl,1)+' мл',''],['Солувит Н',v(e.soluvitMl,1)+' мл',''],
  ['Гепарин',(rs.valid&&rs.heparinUnits!==null?String(rs.heparinUnits):'—')+' Ед',rs.insulinUnits?f(rs.insulinUnits,2)+' Ед · 12 мл':'—'],
  [aaName,v(rs.aaMl,2)+' мл',v(rs.aaRate,1)+' мл/ч','sum'],
  [fatName,v(rs.fatLineMl,2)+' мл',v(rs.fatRate,1)+' мл/ч','sum'],
  ['в т. ч. Виталипид',v(rs.vitalipidMl,1)+' мл',''],
  ['Энтерально',f(rs.enteralMl,2)+' мл',f(en.volumePerKg,1)+' мл/кг'],
  ['Препараты в/в',f(rs.drugMl,2)+' мл',rs.drugsOnTop?'сверх ФП':p.manualDrugMl!==undefined?'ввод врача':'с разведением'],
  ...(rs.enteralExtraFluid?[['Доп. энтеральная жидкость',f(rs.enteralExtraFluid,2)+' мл',''] as [string,string,string]]:[]),
  ...(rs.flush?[['Промывки (в/в)',f(rs.flush,2)+' мл',''] as [string,string,string]]:[]),
  ...(rs.other?[['Прочая жидкость (в/в)',f(rs.other,2)+' мл',''] as [string,string,string]]:[]),
  ['Итого за сутки',f(rs.allFluid,2)+' мл',f(rs.receivedPerKg,2)+' мл/кг','sum'],
 ];
 const over=fluidExcessMl(rs);
 const warnings=rs.warnings.filter(x=>x!==rs.volumeWarning||!over);
 const alerts=[...rs.errors,...(pending.length?['Не вошли в расчёт до заполнения полей (включая объём введения) — '+pending.join(', ')]:[])];
 const enteral=rs.enteralMl!==null&&rs.enteralExtraFluid!==null?rs.enteralMl+rs.enteralExtraFluid:null;
 const plan=rs.fluidPlan;
 const missing=plan.baseAvailable!==null&&plan.baseAvailable<0;
 const glucoseShort=plan.glucoseAvailable!==null&&plan.glucoseAvailable>0&&plan.minGlucoseMl!==null&&plan.minGlucoseMl>plan.glucoseAvailable+1e-6;
 return <aside className="side glass" id="side" aria-label="Жидкость за сутки">
  <h2 className="h">{pending.length?'Неполный расчёт':'Жидкость за сутки'}</h2>
  <div className="big"><span data-testid="total-fluid">{f(rs.allFluid,2)}</span><small>мл</small><span className={'pct'+(high?' w':'')}><span data-testid="line-percent">{v(rs.mainLinePercent,2)}</span> %</span></div>
  <div className="hint">В/в {f(rs.ivTotal,2)} мл + энтерально {f(enteral,2)} мл · ФП {f(rs.total,2)} мл</div>
  {over>0&&<div className="alert err" role="alert" data-testid="fluid-difference">
   <strong>По листу +{f(over,2)} мл к ФП</strong>
   {rs.drugsOnTop&&<div>В подписанном листе препараты в/в ({f(rs.drugMl,2)} мл) добавлены сверх ФП.</div>}
   {rs.overshootMl>0&&(missing
    ?<div>Ещё до основного раствора объём больше ФП на {f(-(plan.baseAvailable??0),2)} мл. Проверьте кормления и остальные назначения.</div>
    :<div>На базу осталось {f(plan.baseAvailable,2)} мл. {glucoseShort
      ?<>Для {f(rs.glucoseGrams,2)} г глюкозы при выбранных {f(plan.highPercent,2)} % нужно {f(plan.minGlucoseMl,2)} мл, доступно {f(plan.glucoseAvailable,2)} мл. В этом объёме концентрация составила бы {f(plan.requiredPercent,2)} % до добавок.</>
      :<>Добавки и проводник занимают {f(plan.additions,2)} мл, глюкоза требует ещё {f(plan.minGlucoseMl,2)} мл.</>}</div>)}
   {!rs.drugsOnTop&&<div>Дозы не изменены. Сверьте {glucoseShort?<a href="#highGlucose" style={{textDecoration:'underline'}}>растворы глюкозы</a>:'состав листа'} и ФП.</div>}
  </div>}
  <dl className="conc" aria-label="Концентрация глюкозы">
   <div><dt>Глюкоза в растворе</dt><dd className={high?'w':undefined}>{v(rs.glucosePercent,2)} <small>%</small></dd><span>{v(rs.glucoseGrams,2)} г в {v(rs.mixVolume,2)} мл глюкозы</span></div>
   <div><dt>Основной раствор</dt><dd className={high?'w':undefined}>{v(rs.mainLinePercent,2)} <small>%</small></dd><span>с электролитами, {v(rs.base,2)} мл · {v(rs.baseRate,2)} мл/ч</span></div>
  </dl>
  {alerts.length>0&&<div className="alerts" role="alert">{alerts.map((x,i)=><div key={i} className="alert err">{x}</div>)}</div>}
  <table className="tab"><tbody>
   <tr className="sum"><td>Основной раствор</td><td className="n">{v(rs.base,2)} мл</td><td className={'r'+(high?' w':'')}>{v(rs.mainLinePercent,2)} %</td></tr>
   {rows.map(([a,b,c,cls],i)=><tr key={i} className={cls}><td>{a}</td><td className="n">{b}</td><td className="r">{c}</td></tr>)}
  </tbody></table>
  <dl className="keys"><div><dt>Белок всего</dt><dd>{v(rs.proteinPlan.achievedPerKg,2)} г/кг</dd></div><div><dt>Жиры в/в</dt><dd>{v(kg&&rs.fatGrams!==null?rs.fatGrams/kg:null,2)} г/кг</dd></div><div><dt>ккал по КР</dt><dd>{v(rs.kr.perKg,0)} /кг</dd></div></dl>
  {p.medicines.length>0&&<MedList p={p} r={r} rs={rs}/>}
  <div className="na"><div><dt>Натрий за сутки</dt><dd><b>{f(rs.sodium.perKg,2)} ммоль/кг</b> · {f(rs.sodium.totalMmol,2)} ммоль</dd></div><div><dt>из растворителей по назначениям</dt><dd>{f(rs.sodium.diluentMmol,2)} ммоль · {f(rs.sodium.diluentPerKg,2)} ммоль/кг</dd></div><div><dt>NaCl в основной линии</dt><dd>{f(rs.sodium.lineMmol,2)} ммоль</dd></div><div className="hint">NaCl 0,9 % даёт 0,154 ммоль/мл. Ориентир КР после начала диуреза 2–3 ммоль/кг/сут, ЭНМТ до 4–5.</div></div>
  {(warnings.length>0||headerIssues.length>0)&&<div className="alerts">{warnings.map(x=><div key={x} className="alert">{x}</div>)}{headerIssues.map(x=><div key={x} className="alert muted">Для печати: {x}</div>)}</div>}
 </aside>;
}

function MedList({p,r,rs}:{p:Inputs;r:Result;rs:Result}){
 return <>
  <h3 className="h">Препараты в листе</h3>
  <ul className="meds">{p.medicines.map(m=>{
   const d=drugs.find(x=>x.id===m.drug);const name=d?d.name:m.drug;const res=r.medicines.find(x=>x.id===m.id);
   if(!res||!res.valid)return <li key={m.id}><b>{name}</b><span className="pend">{res?res.errors.join(' · '):''}</span></li>;
   const times=res.times.map(t=>clock(t,p.start)).join(', ');
   if(res.kind==='continuous')return <li key={m.id}><b>{name}</b><span><em>{ru(m.dose)} {m.unit}</em> · {f(res.rate,1)} мл/ч · {f(res.fluidVolume,1)} мл/сут</span><span>шприц: <em>{f(res.amountMg,2)} мг</em>{res.stockMl!==null?<> ({f(res.stockMl,2)} мл) + {m.diluent.trim()||'растворитель'} {f(res.solventMl,2)} мл</>:<> в {m.diluent.trim()||'растворителе'}</>} = {ru(m.volume)} мл · {formatConcentration(res.concentration)}</span></li>;
   if(res.kind==='blood')return <li key={m.id}><b>{name}</b><span><em>{ru(m.dose)} мл/кг</em> → {f(res.volume,1)} мл · {times} · вне баланса</span></li>;
   const n=24/(numeric(m.interval)||24);const perDay=numeric(m.dose)!==null?numeric(m.dose)!*n:null;
   return <li key={m.id}><b>{name}</b><span><em>{ru(m.dose)} {m.unit||'мг/кг'} × {f(n,0)}</em>{perDay!==null&&<> · {f(perDay,1)} {m.unit||'мг/кг'}/сут</>}</span><span><em>{f(res.doseAmount,2)} {res.doseLabel}</em> на введение · {times}{res.intravenous?<> · {m.diluent.trim()||'растворитель'} до {ru(m.volume)} мл · {f(res.fluidVolume,1)} мл/сут</>:<> · {routeShort(m.route)}, {res.volume!==null&&m.volume.trim()?<>{m.diluent.trim()||'растворитель'} до {ru(m.volume)} мл</>:'без разведения'}</>}</span>{res.loadingMg!==null&&res.loadingMg>0&&<span>нагрузка: <em>{f(res.loadingMg,2)} мг</em> в {m.loadingFirst||'—'}{res.loadingVolume?<> · до {ru(m.loadingVolume)} мл{m.loadingHours.trim()?<> за {ru(m.loadingHours)} ч</>:null}</>:null}</span>}</li>;
  })}</ul>
  <div className="sum2"><span>По назначениям в/в</span><b>{r.estimatedDrugMl===null?'—':'≈ '+f(r.estimatedDrugMl,2)+' мл'}</b></div>
 </>;
}
