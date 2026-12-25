'use client';

import {routeShort} from '@/lib/directory';
import {clock,drugs,fm85ProteinMg,fluidExcessMl,numeric,type Inputs,type Result} from '@/lib/tpn';
import {MedicineMath} from './medicine-math';
import {formatNumber as f,formatConcentration,medicineNumber,rateNumber,medicationRateNumber,volumeNumber,pumpImpact,formatDose} from '@/lib/format';
import {ru} from './fields';

/** Стеклянный «чек» справа: что получилось, построчно, как видит сестра. rs — расчёт без препаратов, у которых ещё нет дозы. */
export function SidePanel({p,r,rs,pending,aaName,fatName,headerIssues}:{p:Inputs;r:Result;rs:Result;pending:string[];aaName:string;fatName:string;headerIssues:string[]}){
 const v=(x:number|null|undefined,d=1)=>f(rs.valid?x:null,d);
 const ml=(x:number|null)=>volumeNumber(rs.valid?x:null);
 const rate=(x:number|null)=>rateNumber(rs.valid?x:null);
 const e=rs.electrolytes;const high=rs.valid&&rs.mainLinePercent!==null&&rs.mainLinePercent>12.5;
 const energy=rs.energy;
 const en=rs.enteralNutrition;const kg=rs.kg;
 const lowName=p.lowSolution==='water'?'воды':p.lowSolution==='nacl'?'NaCl 0,9 %':'глюкозы '+ru(p.lowGlucose)+' %';
 const noBase=rs.noBase;
 const plain=rs.valid&&rs.glucoseGrams===0&&!!rs.lowMl&&p.lowSolution!=='glucose';
 const solvent=p.lowSolution==='nacl'?'NaCl 0,9 %':'Вода для инъекций';
 const baseRows:[string,string,string,string?][]=[
  [plain?solvent:'Глюкоза '+v(rs.glucosePercent,2)+' %',ml(rs.mixVolume)+' мл',plain?'':v(rs.glucoseGrams,2)+' г'],
  [plain?'  Глюкоза в/в':'  из '+lowName+' + глюкозы '+ru(p.highGlucose)+' %',plain?'0 г':ml(rs.lowMl)+' + '+ml(rs.highMl),'в/в '+v(rs.girIv,1)+' из '+v(rs.girTotal,1)+' мг/кг/мин','dim'],
  ['Ca глюконат 10 %',ml(rs.caMl)+' мл',f(rs.calciumMmolPerKg,2)+' ммоль/кг'],
  ['MgSO₄ 25 %',ml(e.mgMl)+' мл',''],['KCl 4 %',ml(e.kclMl)+' мл',''],['NaCl 0,9 %',ml(e.nacl09Ml)+' мл',''],
  ['NaCl 10 %',ml(e.nacl10Ml)+' мл',''],
  ['Аддамель Н',ml(e.addamelMl)+' мл',''],['Дипептивен',ml(e.dipeptivenMl)+' мл',''],['Солувит Н',ml(e.soluvitMl)+' мл',''],
  ['Гепарин',(rs.valid&&rs.heparinUnits!==null?String(rs.heparinUnits):'—')+' Ед',''],
 ];
 const rows:[string,string,string,string?][]=[
  ...(noBase?[]:baseRows),
  ...(rs.insulinUnits?[['Инсулин',medicineNumber(rs.valid?rs.insulinUnits:null)+' Ед','12 мл'] as [string,string,string]]:[]),
  [aaName,ml(rs.aaMl)+' мл',rate(rs.aaRate)+' мл/ч','sum'],
  [fatName,ml(rs.fatLineMl)+' мл',rate(rs.fatRate)+' мл/ч','sum'],
  ['в т. ч. Виталипид',ml(rs.vitalipidMl)+' мл',''],
  ['Энтерально',volumeNumber(rs.enteralMl)+' мл',f(en.volumePerKg,1)+' мл/кг'],
  ...(en.fm85&&en.daily?[['В т. ч. белок FM 85',fm85ProteinMg(en.fm85.sachets)+' мг','за сутки'] as [string,string,string]]:[]),
  ['Препараты в/в',volumeNumber(rs.drugMl)+' мл',rs.drugsOnTop?'сверх плана':p.manualDrugMl!==undefined?'ввод врача':'с разведением'],
  ...(rs.enteralExtraFluid?[['Доп. энтеральная жидкость',volumeNumber(rs.enteralExtraFluid)+' мл',''] as [string,string,string]]:[]),
  ...(rs.flush?[['Промывки (в/в)',volumeNumber(rs.flush)+' мл',''] as [string,string,string]]:[]),
  ...(rs.other?[['Прочая жидкость (в/в)',volumeNumber(rs.other)+' мл',''] as [string,string,string]]:[]),
  ['Итого за сутки',volumeNumber(rs.allFluid)+' мл',f(rs.receivedPerKg,1)+' мл/кг','sum'],
 ];
 const effects=rs.valid?[
  ['Основной раствор',pumpImpact(rs.baseRate,rs.base,numeric(p.baseHours))],
  [aaName,pumpImpact(rs.aaRate,rs.aaMl,rs.aaInfusionHours)],
  [fatName,pumpImpact(rs.fatRate,rs.fatLineMl,numeric(p.fatHours))],
 ].filter(([,impact])=>impact):[];
 const over=fluidExcessMl(rs);
 const warnings=rs.warnings.filter(x=>x!==rs.volumeWarning||!over);
 const alerts=[...rs.errors,...(pending.length?['Не вошли в расчёт до заполнения полей (включая объём введения) — '+pending.join(', ')]:[])];
 const enteral=rs.enteralMl!==null&&rs.enteralExtraFluid!==null?rs.enteralMl+rs.enteralExtraFluid:null;
 const plan=rs.fluidPlan;
 const missing=plan.baseAvailable!==null&&plan.baseAvailable<0;
 const glucoseShort=plan.glucoseAvailable!==null&&plan.glucoseAvailable>=0&&plan.minGlucoseMl!==null&&plan.minGlucoseMl>plan.glucoseAvailable+1e-6;
 const complete=rs.valid&&!pending.length;
 return <aside className="side glass" id="side" aria-label="Получит за сутки">
  <h2 className="h">{complete?'Получит за сутки':'Неполный расчёт'}</h2>
  <div className="big"><span data-testid="total-fluid">{ml(rs.allFluid)}</span><small>мл</small><span className="per-kg">{v(rs.receivedPerKg,1)} мл/кг</span></div>
  <div className="fluid-split">В/в <b>{ml(rs.ivTotal)} мл</b> · Энтерально <b>{ml(enteral)} мл</b></div>
  {over>0&&<div className="alert err" role="alert" data-testid="fluid-difference">
   <strong>На {volumeNumber(over)} мл выше плана</strong>
   {rs.drugsOnTop&&<div>В/в препараты добавлены сверх плана ({volumeNumber(rs.drugMl)} мл).</div>}
   {rs.overshootMl>0&&(missing
    ?<div>Без основного раствора уже на {volumeNumber(-(plan.baseAvailable??0))} мл больше плана.</div>
    :glucoseShort
     ?<div>С <a href="#highGlucose" style={{textDecoration:'underline'}}>глюкозой {f(plan.highPercent,2)} %</a> основной раствор не поместится в суточный объём.</div>
     :<div>Основной раствор с добавками не поместится в суточный объём.</div>)}
  </div>}
  {noBase?<div className="fluid-split" role="status"><b>Без базы</b>{rs.valid&&!!rs.shortfallMl&&<> · До плана {ml(rs.shortfallMl)} мл</>}</div>:<dl className="conc" aria-label="Концентрация глюкозы">
   <div><dt>Глюкоза в растворе</dt><dd className={high?'w':undefined}>{v(rs.glucosePercent,2)} <small>%</small></dd><span>{v(rs.glucoseGrams,2)} г в {ml(rs.mixVolume)} мл {plain?lowName:'раствора'}</span></div>
   <div><dt>Основной раствор</dt><dd className={high?'w':undefined}><span data-testid="line-percent">{v(rs.mainLinePercent,2)}</span> <small>%</small></dd><span>{e.sumMl?'с электролитами, ':''}{ml(rs.base)} мл · {rate(rs.baseRate)} мл/ч</span></div>
  </dl>}
  {alerts.length>0&&<div className="alerts" role="alert">{alerts.map((x,i)=><div key={i} className="alert err">{x}</div>)}</div>}
  <table className="tab"><tbody>
   {!noBase&&<tr className="sum"><td>Основной раствор</td><td className="n">{ml(rs.base)} мл</td><td className={'r'+(high?' w':'')}>{v(rs.mainLinePercent,2)} %</td></tr>}
   {rows.map(([a,b,c,cls],i)=><tr key={i} className={cls}><td>{a}</td><td className="n">{b}</td><td className="r">{c}</td></tr>)}
  </tbody></table>
  {effects.length>0&&<details className="daily-energy">
   <summary>Объёмы при шаге помпы 0,1 мл/ч</summary>
   {effects.map(([line,impact])=><p className="hint" key={line}><b>{line}</b> · {impact}</p>)}
  </details>}
  <dl className="keys"><div><dt>Белок всего</dt><dd>{v(rs.proteinPlan.achievedPerKg,2)} г/кг</dd></div><div><dt>Жиры в/в</dt><dd>{v(kg&&rs.fatGrams!==null?rs.fatGrams/kg:null,2)} г/кг</dd></div><div><dt>{energy.legacy?'Без в/в АК':'Энергия за сутки'}</dt><dd data-testid="kcal-kg">{v(energy.perKg,energy.legacy?0:1)} <small>ккал/кг</small></dd></div></dl>
  {energy.legacy?<p className="hint">Подписанный лист · прежний расчёт без в/в аминокислот</p>
   :energy.missingLipid?<p className="hint">Энергия жиров · состав эмульсии не указан</p>
   :rs.valid&&<details className="daily-energy">
    <summary>Энергия питания <b data-testid="kcal-day">{v(energy.totalKcal,2)} ккал/сут</b></summary>
    <dl>
     <div><dt>Энтерально</dt><dd>{v(energy.enteralKcal,2)} ккал</dd></div>
     <div><dt>Парентерально</dt><dd>{v(energy.parenteralKcal,2)} ккал</dd></div>
     <div><dt>Глюкоза в/в</dt><dd>{v(energy.glucoseKcal,2)} ккал</dd></div>
     <div><dt>Аминокислоты в/в</dt><dd data-testid="kcal-aa">{v(energy.aminoKcal,2)} ккал</dd></div>
     <div><dt>Жировая эмульсия</dt><dd>{v(energy.fatKcal,2)} ккал</dd></div>
     {!!energy.carrierKcal&&<div><dt>Глюкоза в проводнике</dt><dd>{v(energy.carrierKcal,2)} ккал</dd></div>}
     {!!energy.dipeptideKcal&&<div><dt>Дипептивен 20 %</dt><dd>{v(energy.dipeptideKcal,2)} ккал</dd></div>}
    </dl>
    {!!energy.carrierKcal&&<p>Глюкоза проводника учтена в калориях отдельно. В показатель GIR основной линии она не входит.</p>}
    <p>Учтены все кормления. Энергия витаминных добавок, лекарств и их растворителей в итог не входит.</p>
   </details>}
  {p.medicines.length>0&&<MedList p={p} r={r} rs={rs}/>}
  <div className="na"><div><dt>Натрий за сутки</dt><dd><b>{f(rs.sodium.perKg,2)} ммоль/кг</b> · {f(rs.sodium.totalMmol,2)} ммоль</dd></div><div><dt>из растворителей по назначениям</dt><dd>{f(rs.sodium.diluentMmol,2)} ммоль · {f(rs.sodium.diluentPerKg,2)} ммоль/кг</dd></div>{!noBase&&<div><dt>NaCl в основной линии</dt><dd>{f(rs.sodium.lineMmol,2)} ммоль</dd></div>}<div className="hint">NaCl 0,9 % даёт 0,154 ммоль/мл. Ориентир КР после начала диуреза 2–3 ммоль/кг/сут, ЭНМТ до 4–5.</div></div>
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
   if(res.kind==='continuous'&&m.mode==='continuous')return <li key={m.id}><b>{name}</b>
    <span><em>{ru(m.dose)} {m.unit}</em> · {medicationRateNumber(res.rate,m.method==='rate')} мл/ч · {volumeNumber(res.fluidVolume)} мл/сут</span>
    <span>В шприце <em>{formatDose(res.amountMg,'мг',m.method==='amount')}</em> · {m.diluent.trim()||'растворитель'} до {ru(m.volume)} мл · {formatConcentration(res.concentration)}</span>
    <MedicineMath m={m} res={res}/></li>;
   if(res.kind==='blood')return <li key={m.id}><b>{name}</b><span><em>{ru(m.dose)} мл/кг</em> → {volumeNumber(res.volume)} мл · {times} · вне баланса</span></li>;
   return <li key={m.id}><b>{name}</b>
    <span><em>{ru(m.dose)} {m.unit}</em> · каждые {ru(m.interval)} ч · {routeShort(m.route)}</span>
    <span><em>{formatDose(res.doseAmount,res.doseLabel,!m.unit.endsWith('/кг'))}</em> на введение · {res.skipToday?'сегодня пропуск':times}
     {res.intravenous?<>{m.volume.trim()?<> · {m.diluent.trim()||'растворитель'} до {ru(m.volume)} мл</>:' · без разведения'} · {volumeNumber(res.fluidVolume)} мл/сут</>:<> · вне баланса</>}</span>
    {res.loadingMg!=null&&<span>Нагрузка <em>{formatDose(res.loadingMg)}</em> в {m.loadingFirst||'—'}{res.loadingVolume?<> · до {ru(m.loadingVolume)} мл</>:null}</span>}
    <MedicineMath m={m} res={res}/></li>;
  })}</ul>
  <div className="sum2"><span>По назначениям в/в</span><b>{r.estimatedDrugMl===null?'—':volumeNumber(r.estimatedDrugMl)+' мл'}</b></div>
 </>;
}
