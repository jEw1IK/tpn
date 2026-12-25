import {preparationDisplay} from './medicine-display.ts';
import {formatNumber,formatConcentration,medicineNumber,volumeNumber,formatDose,doseDisplay,exactTenths,pumpImpact} from './format.ts';
import {buildNurseRows,lowSolutionLabel,type NurseRow} from './nurse-sheet.ts';
import {feedingHours,routeMinutes,routeShort,takesDilution} from './directory.ts';
import {clock,enteredMinutes,firstOffset,hoursLabel,numeric,scheduleDay,type Group,type Inputs,type Result} from './tpn.ts';

export type WorkingRow={
 id:string;
 kind:NurseRow['kind'];
 label:string;
 /** Short administration instructions. Newlines separate at most three semantic lines. */
 instruction:string;
 /** Что набрать, построчно: название и объём. На печати идёт крупно, вместо первой строки instruction. */
 recipe?:[string,string][];
 /** Остальное из instruction, когда есть recipe: путь, время, скорость, расчётные величины. */
 detail?:string;
 /** Препараты на печати в одну строку: доза справа от названия и строка «что набрать · путь · кратность». Время — стрелками в клетках часов. */
 dose?:string;
 brief?:string;
 /** Сутки курса препарата: отдельная клетка слева от названия. */
 courseDay?:number|null;
 /** Volume entering the balance of these calculation days, not the prepared dose or syringe. */
 volume:string;
 rate:string;
 /** Explicit prescribed start times only; +1 denotes the following calendar date. */
 timing:string[];
 partial:boolean;
 medicineId?:string;
 group?:Group;
 preparedVolume?:string;
 preparation?:string;
 /** Pre-filled hour cells (feeding volumes); empty strings stay blank for manual marks. */
 marks?:string[];
 fm85?:NurseRow['fm85'];
 warning?:string;
 /** Full references are for the optional appendix, not the hourly execution grid. */
 notes?:string[];
};
export type WorkingRows={infusion:WorkingRow[];medication:WorkingRow[];support:WorkingRow[]};

const entered=(value:string)=>value.trim().replaceAll('.',',')||'—';
const routeLabel=(route:string)=>routeShort(route)||'путь не указан';
function clockTime(offset:number|null,start:string):string{
 if(offset===null)return '—';
 const day=scheduleDay(offset,start);if(day===null)return '—';
 return clock(offset,start)+(day>0?' +1':'');
}

/** A compact working view of the existing calculation. Full descriptions remain in buildNurseRows. */
export function buildWorkingRows(p:Inputs,r:Result):WorkingRows{
 const fullRows=buildNurseRows(p,r);
 const full=(id:string)=>fullRows.find(row=>row.id===id)!;
 const show=(value:number|null|undefined,digits=2)=>formatNumber(r.valid?value:null,digits);
 const make=(row:NurseRow,instruction:string,extra:Partial<WorkingRow>={}):WorkingRow=>({
  id:row.id,kind:row.kind,label:row.label,instruction:row.fm85?instruction+'\n'+row.fm85.instruction:instruction,
  volume:row.volume,rate:row.rate,timing:[],partial:false,...(row.fm85?{fm85:row.fm85}:{}),
  ...(row.medicineId?{medicineId:row.medicineId,group:row.group}:{}),...(row.notes?{notes:row.notes}:{}),...extra,
 });
 // Display component volumes independently of the unrounded calculation.
 const ml=(value:number|null|undefined)=>volumeNumber(r.valid?value:null);
 const e=r.electrolytes;
 const electrolyteList=([
  ['Ca глюконат 10%',e.caMl,p.calciumMlPerKg,'мл/кг'],['KCl 4%',e.kclMl,p.kcl,'ммоль/кг'],['NaCl 10%',e.nacl10Ml,p.nacl10,'ммоль/кг'],['NaCl 0,9%',e.nacl09Ml,p.nacl09,'ммоль/кг'],
  ['MgSO₄ 25%',e.mgMl,p.magnesium,'мл/кг'],['Солувит',e.soluvitMl,p.soluvit,'мл/кг'],['Дипептивен',e.dipeptivenMl,p.dipeptiven,'мл/кг'],['Аддамель',e.addamelMl,p.addamel,'мл'],
 ] as [string,number|null,string,string][]).filter(([,,dose])=>numeric(dose)!==0);
 const electrolytes=electrolyteList.map(([label,volume,dose,unit])=>`${label} ${ml(volume)} мл (${entered(dose)} ${unit})`);
 // Keep the prescribed dose next to any approximate electrolyte volume.
 const electrolyteRecipe=electrolyteList.map(([label,volume,dose,unit]):[string,string]=>{
  const prescribed=r.valid&&volume!==null&&!exactTenths(volume)?` · ${entered(dose)} ${unit}`:'';
  return [label+prescribed,`${ml(volume)} мл`];
 });
 const baseRecipe:[string,string][]=[
  [lowSolutionLabel(p),`${ml(r.lowMl)} мл`],[`Глюкоза ${entered(p.highGlucose)}%`,`${ml(r.highMl)} мл`],
  ...electrolyteRecipe,...(r.carrierMl?[[`Проводник${r.carrierName?` ${r.carrierName}`:''}`,`${ml(r.carrierMl)} мл`] as [string,string]]:[]),
  ['Гепарин',`${r.valid&&r.heparinUnits!==null?r.heparinUnits:'—'} Ед`],
 ];
 const baseDetail=`За ${entered(p.baseHours)} ч · глюкоза ${show(r.glucoseGrams,2)} г, ${show(r.glucosePercent,2)}% в растворе глюкозы, ${show(r.mainLinePercent,2)}% в линии · GIR ${show(r.actualGir,1)} · гепарин ${r.valid&&r.heparinUnits!==null?r.heparinUnits:'—'} Ед`;
 const withImpact=(text:string,rate:number|null,volume:number|null,hours:number|null)=>
  [text,r.valid&&pumpImpact(rate,volume,hours)].filter(Boolean).join('\n');
 const infusion=[
  ...(r.valid&&r.noBase?[]:[make(full('base'),[
   `${lowSolutionLabel(p)} ${ml(r.lowMl)} + глюкоза ${entered(p.highGlucose)}% ${ml(r.highMl)}${r.electrolytes.sumMl?` + электролиты ${ml(r.electrolytes.sumMl)}`:''}${r.carrierMl?` + проводник ${ml(r.carrierMl)}`:''} мл`,
   ...(electrolytes.length?[electrolytes.join('; ')]:[]),
   baseDetail,
  ].join('\n'),{recipe:baseRecipe.filter(e=>e[1]!=='0 мл'),detail:withImpact('',r.baseRate,r.base,numeric(p.baseHours))})]),
  ...(!r.valid||r.aaMl!==0?[(()=>{const aaText=`${show(r.proteinPlan.requiredIvPerKg)} г/кг/сут → ${show(r.aaGrams)} г · за ${r.aaPauses?`${show(r.aaInfusionHours,1)} ч (паузы на антибиотики ${show(r.aaPauses,1)} ч)`:`${entered(p.aaHours)} ч`}`;
   return make(full('amino'),aaText,{recipe:[[`Аминокислоты ${entered(p.aaPercent)}%`,`${ml(r.aaMl)} мл`]],detail:withImpact(aaText,r.aaRate,r.aaMl,r.aaInfusionHours)});})()]:[]),
  ...(r.valid&&r.fatLineMl===0?[]:[make(full('fat'),`${entered(p.fat)} г/кг/сут → ${show(r.fatGrams)} г${r.enteralSubtracted.fatG?' в/в после смеси':''} · эмульсия ${ml(r.fatMl)} мл${r.vitalipidMl?` + Виталипид ${ml(r.vitalipidMl)} мл`:''} · за ${entered(p.fatHours)} ч`,
   {recipe:[[`Жировая эмульсия ${entered(p.fatPercent)}%`,`${ml(r.fatMl)} мл`],...(r.vitalipidMl?[[exactTenths(r.vitalipidMl)?'Виталипид':`Виталипид · ${entered(p.vitalipid)} мл/кг`,`${ml(r.vitalipidMl)} мл`] as [string,string]]:[])],detail:withImpact(`${entered(p.fat)} г/кг/сут → ${show(r.fatGrams)} г${r.enteralSubtracted.fatG?' в/в после смеси':''} · за ${entered(p.fatHours)} ч`,r.fatRate,r.fatLineMl,numeric(p.fatHours))})]),
  ...(r.valid&&r.insulinMl?[make(full('insulin'),`${entered(p.insulin)} Ед/кг/ч → ${medicineNumber(r.valid?r.insulinUnits:null)} Ед/сут в 12 мл воды для инъекций · 0,5 мл/ч`)]:[]),
 ];
 const medication:WorkingRow[]=[];
 for(const m of p.medicines){
  const med=r.medicines.find(result=>result.id===m.id),ready=r.valid&&med?.valid===true;
  const medShow=(value:number|null|undefined)=>formatDose(ready?value:null);
  const medMl=(value:number|null|undefined)=>volumeNumber(ready?value:null);
  const periodic=m.mode==='intermittent',row=full(m.id),blood=med?.kind==='blood';
  const display=ready&&med?preparationDisplay(m,med):null;
  const stock=med?.stockMl;
  const neat=takesDilution(m.route)&&stock!=null&&!m.volume.trim();
  const prepared=neat?medMl(stock):entered(m.volume);
  const partial=ready&&periodic&&!blood&&med?.minutes!=null&&med.times.some(t=>t+med.minutes!>1440);
  const warning=partial?`${med!.times.length>1?'Последнее введение частично, всего':'Часть'} за сутки ${row.volume} мл, полный объём введения ${prepared} мл.`:undefined;
  const timing=ready&&(periodic||blood)?med!.times.map(t=>clockTime(t,p.start)):[];
  const when=timing.length?timing.join(', '):(periodic||blood?'время —':'');
  if(blood){
   medication.push(make(row,`${medMl(med?.volume)} мл · ${routeLabel(m.route)} · ${row.rate} мл/ч\nВне баланса жидкости · ${when}`,{timing,courseDay:med?.courseDay}));
   continue;
  }
  const minutes=med?.minutes??enteredMinutes(m.infusionHours,m.minutes);
  const over=minutes!==null&&minutes>0&&!/\(за /.test(m.route)?` за ${hoursLabel(minutes)}`:'';
  const oral=!takesDilution(m.route)||(!med?.intravenous&&!m.volume.trim()&&!neat);
  const diluent=m.diluent.trim()||'растворитель не задан';
  const stockText=stock==null?'':`${medMl(stock)} мл из ${entered(m.stock)} мг/мл`;
  const doseUnit=med?.doseLabel||'мг';
  const keepPrescribed=ready&&doseUnit==='мл'&&med?.doseAmount!=null&&!exactTenths(med.doseAmount);
  const shown=periodic?doseDisplay(ready?med?.doseAmount:null,doseUnit,!m.unit.endsWith('/кг'))
   :doseDisplay(ready?med?.amountMg:null,'мг',m.method==='amount');
  const order=`${entered(m.dose)} ${m.unit}`;
  const dose=keepPrescribed?order:periodic?shown.text:`${shown.text} в шприце`;
  const prescribed=!keepPrescribed&&shown.rounded?order:'';
  const noDilution=`без разведения${med&&!med.intravenous?', вне баланса':''}`;
  const toVolume=`${diluent} до ${prepared} мл`;
  const byDose=(volume:string,small:boolean)=>{
   const solution=small?`Конечный объём ${volume} мл · ${diluent}`:`${diluent} до ${volume} мл`;
   return `Исх. ${entered(m.stock)} мг/мл · ${volume?solution:noDilution}`;
  };
  const mix=display?.doseOnly?byDose(neat?'':prepared,display.small)
   :oral?noDilution:neat?`${stockText} без разведения`:stockText?`${stockText} + ${toVolume}`:toVolume;
  const syringeHours=ready?formatNumber(med?.syringeHours,2):'—';
  const routeLine=periodic?`${routeLabel(m.route)}${over} · каждые ${entered(m.interval)} ч`
   :`${routeLabel(m.route)} · ${row.rate} мл/ч · инфузия ${entered(m.hours)} ч · шприц на ${syringeHours} ч`;
  const ruDay=(iso:string)=>iso.slice(8,10)+'.'+iso.slice(5,7);
  const skipNote=med?.skipToday&&med.nextDoseDate?`сегодня пропуск · следующее введение ${ruDay(med.nextDoseDate)}`:med?.nextDoseDate?`следующее ${ruDay(med.nextDoseDate)}`:'';
  const concentration=periodic?'':formatConcentration(ready?med?.concentration:null);
  const brief=[skipNote,prescribed,mix,concentration,routeLine,warning].filter(Boolean).join(' · ');
  const instruction=[
   periodic?`${dose} на введение · ${routeLine}`:`${dose} · ${concentration} · ${routeLine}`,
   [prescribed,mix,when].filter(Boolean).join(' · '),warning,
  ].filter(Boolean).join('\n');
  const recipe:[string,string][]=[[periodic?'Доза':'В шприце',dose]];
  if(display?.doseOnly)recipe.push(['Раствор',mix]);
  else if(!oral){
   if(stock!=null)recipe.push([`Препарат ${entered(m.stock)} мг/мл`,`${medMl(stock)} мл`]);
   if(neat)recipe.push(['Без разведения','']);
   else recipe.push([diluent,`до ${prepared} мл`]);
  }
  const built=make(row,instruction,{timing,partial,warning,preparedVolume:prepared,courseDay:ready?med?.courseDay??null:null,
   recipe,detail:[routeLine,when,warning].filter(Boolean).join(' · '),dose,brief});
  if(!periodic)infusion.push(built);else medication.push(built);
  if(m.loading){
   const load=full(m.id+'-loading'),offset=firstOffset(m.loadingFirst,p.start),loadMinutes=routeMinutes(m.route)??enteredMinutes(m.loadingHours,m.loadingMinutes);
   const loadPartial=ready&&offset!==null&&loadMinutes!==null&&offset+loadMinutes>1440;
   const loadWarning=loadPartial?`Часть за сутки ${load.volume} мл (${medShow(med?.loadingDeliveredMg)}), полный объём нагрузки ${entered(m.loadingVolume)} мл.`:undefined;
   const loadTiming=ready?[clockTime(offset,p.start)]:[];
   const review=ready&&med?preparationDisplay(m,med,true):null;
   const {text:loadDose,rounded:loadRounded}=doseDisplay(ready?med?.loadingMg:null);
   const loadPrescribed=loadRounded?`${entered(m.loadingDose)} ${m.unit.startsWith('мкг')?'мкг':'мг'}/кг`:'';
   const loadMix=!takesDilution(m.route)?'без разведения':review?.doseOnly?byDose(entered(m.loadingVolume),review.small)
    :[review?.ml!=null?`${medMl(review.ml)} мл из ${entered(m.stock)} мг/мл`:'',`${diluent} до ${entered(m.loadingVolume)} мл`].filter(Boolean).join(' + ');
   const loadRoute=`${routeLabel(m.route)}${loadMinutes&&!/\(за /.test(m.route)?` за ${hoursLabel(loadMinutes)}`:''}`;
   medication.push(make(load,[
    `${loadDose} на нагрузку · ${loadRoute}`,
    [loadPrescribed,loadMix,loadTiming.join(', ')||'время —'].filter(Boolean).join(' · '),loadWarning,
   ].filter(Boolean).join('\n'),{timing:loadTiming,partial:loadPartial,warning:loadWarning,preparedVolume:entered(m.loadingVolume),
    recipe:[['Нагрузочная доза',loadDose],['Раствор',loadMix]],
    dose:loadDose,courseDay:ready?med?.courseDay??null:null,
    brief:[loadPrescribed,loadMix,loadRoute,'однократно',loadWarning].filter(Boolean).join(' · '),
    detail:[loadRoute,loadTiming.join(', ')||'время —',loadWarning].filter(Boolean).join(' · ')}));
  }
 }
 const support:WorkingRow[]=[];
 const en=r.enteralNutrition;
 const [enteral,...extraRows]=fullRows.filter(row=>row.kind==='enteral');
 const feeding=p.enteralMode==='feeds'?`${entered(p.feedingMl)} мл × ${entered(p.feedingCount)} кормлений`:
  p.enteralMode==='feeds8'?`по часам: ${feedingHours.map((hour,index)=>`${hour.slice(0,2)}ʰ ${entered(p.feeds[index]??'')}`).join(' · ')} мл${p.feedingRoute?`; ${p.feedingRoute.toLowerCase()}`:''}`:
  p.enteralMode==='daily'?`${entered(p.enteralVolume)} мл/сут`:`${entered(p.enteral)} мл/кг/сут`;
 const trophicNote=r.valid&&en.volumeMl?(en.counted?'':' Трофическое: объём учтён в суточной жидкости, нутриенты в ПП не учтены.'):'';
 support.push(make(enteral,r.valid&&!en.formula&&r.enteralMl===0?'':`${en.formula?.name||'Смесь не выбрана'}; ${feeding}.${trophicNote}`,{marks:p.enteralMode==='feeds8'?enteral.marks:undefined}));
 for(const [i,row] of (p.extraFeeds??[]).entries()){
  const extra=extraRows[i];
  support.push(make(extra,`${extra.label.replace('Смесь: ','')}; по часам: ${feedingHours.map((hour,index)=>`${hour.slice(0,2)}ʰ ${entered(row.feeds[index]??'')}`).join(' · ')} мл${row.route?`; ${row.route.toLowerCase()}`:''}.`,{marks:extra.marks}));
 }
 for(const row of fullRows.filter(row=>row.kind==='other'||row.kind==='flush'))support.push(make(row,
  row.kind==='flush'?'Суммарный объём промывок за сутки.':'Состав и путь введения заполнить вручную.'));
 return {infusion,medication,support};
}
