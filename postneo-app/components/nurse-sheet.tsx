import {formatNumber as f,volumeNumber} from '@/lib/format';
import {formatDate,nextDate,sexNames,type PatientHeader} from '@/lib/patient-header';
import {buildNurseHours,feedingMarks,type NurseHour} from '@/lib/nurse-sheet';
import {buildWorkingRows,type WorkingRow} from '@/lib/nurse-working-sheet';
import {drugs,fluidExcessMl,fm85ProteinMg,numeric,type Inputs,type Result} from '@/lib/tpn';
import {BrandMark} from '@/components/brand-mark';

/* Печатный лист А4 альбомный: лицевая сторона с инфузиями и препаратами, оборот с кормлениями, КОС и диурезом.
   Размеры в миллиметрах совпадают с CSS (.nurse-page), поэтому разбиение на страницы считается заранее. */
/* Константы сняты с реальной вёрстки: шапка с таблицей пациента 30,5 мм, сводка 8,7, заголовок раздела с шапкой таблицы 6,5, подвал 5,3. */
const MM={content:195,header:30.5,summary:8.7,section:6.5,blank:6.4,minRow:8.6,minMed:8.6,line:3.45,rx:4.35,heading:3.7,labelChars:31,pad:2.4,charsPerLine:44,footer:5.3,maxBlank:18};
const lines=(text:string)=>text.split('\n').reduce((n,l)=>n+Math.max(1,Math.ceil(l.length/MM.charsPerLine)),0);
/** Текст под рецептом: когда есть recipe, идёт detail; иначе вся инструкция (в строках препаратов — одной строкой). */
/** Один компонент с тем же именем, что и строка: объём пишется в заголовке строки, без отдельного списка. */
const inlineRecipe=(row:WorkingRow)=>!!row.recipe&&row.recipe.length===1&&row.recipe[0][0]===row.label;
const rowText=(row:WorkingRow,compact?:boolean)=>{const t=row.brief?row.brief:row.recipe?(row.detail??''):row.instruction;return compact&&!row.recipe?t.replace(/\n/g,' · '):t;};
/** Объёмы в строке препарата выделяются жирным: медсестра ищет глазами «мл». */
const emphMl=(text:string)=>text.split(/((?:до )?(?:< )?\d+(?:,\d+)?\s?мл)/).map((part,i)=>i%2?<b className="quantity" key={i}>{part}</b>:part);
const DENSE={name:'108mm',charsPerLine:65,line:3.4,pad:2.0,minRow:6.8};
/** Плотная строка препарата: название, доза и разведение одной строкой текста. */
const denseText=(row:WorkingRow)=>[row.label,row.dose,row.brief?.replace(/\n/g,' · ')].filter(Boolean).join(' · ')+(row.preparation?' · '+row.preparation:'');
function rowMm(row:WorkingRow,compact:boolean,dense=false){
 if(dense&&row.brief){const n=Math.ceil(denseText(row).length/DENSE.charsPerLine);return Math.max(DENSE.minRow,n*DENSE.line+DENSE.pad);}
 const text=rowText(row,compact);
 const n=(text?lines(text):0)+(row.preparation?lines(row.preparation):0);
 const head=Math.max(1,Math.ceil(row.label.length/MM.labelChars))*MM.heading;
 return Math.max(compact?MM.minMed:MM.minRow,head+(inlineRecipe(row)||row.brief?0:(row.recipe?.length??0))*MM.rx+n*MM.line+MM.pad);
}
/** Страницы лицевой стороны: первая несёт инфузии, препараты переходят дальше целыми строками. */
function paginate(infusion:WorkingRow[],medication:WorkingRow[],dense=false){
 const pages:{infusion:WorkingRow[];medication:WorkingRow[];blanks:number}[]=[];
 const capacity=(first:boolean)=>MM.content-MM.header-MM.footer-(first?MM.summary+MM.section*2:MM.section);
 let page={infusion,medication:[] as WorkingRow[],blanks:0};
 let used=infusion.reduce((s,r)=>s+rowMm(r,false,dense),0);
 for(const row of medication){
  const mm=rowMm(row,true,dense);
  if(used+mm>capacity(pages.length===0)&&(page.infusion.length||page.medication.length)){pages.push(page);page={infusion:[],medication:[],blanks:0};used=0;}
  page.medication.push(row);used+=mm;
 }
 // Запас 2 мм: реальные строки чуть выше оценки, лишняя пустая строка вытолкнула бы подвал за край листа.
 const fit=(room:number)=>Math.max(0,Math.min(MM.maxBlank,Math.floor((room-2)/MM.blank)));
 page.blanks=fit(capacity(pages.length===0)-used);
 pages.push(page);
 // Второй лицевой лист появляется только когда препараты не помещаются на первом; ради пустых строк лист не добавляется.
 return pages;
}

function feedLabel(feeds:readonly string[]){
 const portion=numeric(feeds[0]);
 if(feeds.length===8&&portion!==null&&portion>0&&feeds.every(v=>numeric(v)===portion))return <small> · по {feeds[0].replace('.',',')} мл × 8</small>;
 return feeds.some(v=>(numeric(v)??0)>0)?<small> · по часам</small>:null;
}
const hourClass=(x:NurseHour,extra='')=>'h'+(x.index%6===0&&x.index?' b1':'')+(x.time.startsWith('00:')?' d0':'')+(extra?' '+extra:'');
/** Each fortified milk keeps its own second line. One volume cell spans both lines. */
function FeedRow({name,route,feeds,hours,volume,perKg,marks,fm85}:{
 name?:string;route:string;feeds:string[];hours:NurseHour[];volume:string;perKg:string;marks:string[];fm85?:WorkingRow['fm85'];
}){
 const span=fm85?2:undefined;
 const short=fm85?{height:'3.8mm',lineHeight:1.05}:undefined;
 const label=fm85?{paddingBlock:'0.25mm',lineHeight:1.05}:undefined;
 return <>
  <tr>
   <th scope="row" style={label}>{name||'Смесь не выбрана'}{route&&<small> · {route.toLowerCase()}</small>}{!fm85&&feedLabel(feeds)}</th>
   <td rowSpan={span} className="v">{volume}</td><td rowSpan={span} className="k">{perKg}</td>
   {hours.map(x=><td key={x.index} style={short} className={hourClass(x,marks[x.index]?'feed':'')}>{marks[x.index]||''}</td>)}
  </tr>
  {fm85&&<tr>
   <th scope="row" style={label}>{fm85.marks?'FM 85 · доля пакетика (1 г)':fm85.instruction}</th>
   {hours.map(x=><td key={x.index} style={short} className={hourClass(x,fm85.marks?.[x.index]?'feed':'')}>{fm85.marks?.[x.index]||''}</td>)}
  </tr>}
 </>;
}
function HourHead({hours}:{hours:NurseHour[]}){return <>{hours.map(x=><th key={x.index} className={x.nextDay?'d1':undefined}>{x.time.slice(0,2)}{x.nextDay&&<sup>+1</sup>}</th>)}</>;}
function Cols({hours,name}:{hours:NurseHour[];name:string}){return <colgroup><col className="d"/><col className="n" style={{width:name}}/><col className="v"/><col className="r"/>{hours.map(x=><col key={x.index}/>)}</colgroup>;}

function Header({p,header,r,title,sub,compact}:{p:Inputs;header:PatientHeader;r:Result;title:string;sub:string;compact?:boolean}){
 const over=fluidExcessMl(r);
 const dyn=r.dynamics;const dynText=dyn.dayGrams===null?'—':(dyn.dayGrams>0?'+':'')+f(dyn.dayGrams,0)+' г'+(dyn.birthPercent===null?'':' · '+f(dyn.birthPercent,0)+' %');
 const fields:[string,string,string?][]=[['Фамилия',p.surname.trim()||'—','name'],['№ истории',p.historyNumber.trim()||'—'],['Дата рожд.',formatDate(p.birthDate)],['Пол',sexNames[p.sex]||'—'],['Сутки',p.day||'—'],['ПКВ',header.pcv?header.pcv.weeks+' нед '+header.pcv.days+' дн':'—'],['ГВ при рожд.',(p.gestation||'—')+' нед '+(p.gestationDays||'0')+' дн'],['Масса рожд.',f(numeric(p.birthWeight),0)+' г'],['Сегодня',f(numeric(p.weightToday)??numeric(p.weight),0)+' г'],['Для счёта',f(numeric(p.weight),0)+' г'],['Динамика',dynText]];
 return <>
  <header className="hd"><BrandMark className="mark"/><h1>{title}<small>{over>0?<>Получит за сутки {volumeNumber(r.allFluid)} мл · на {volumeNumber(over)} мл выше плана · сверить с врачом до введения</>:sub}</small></h1><div className="date"><span>Дата листа</span><b>{formatDate(p.sheetDate)}</b><i>расчётные сутки {formatDate(p.sheetDate)} {p.start} → {nextDate(p.sheetDate)} {p.start}</i></div></header>
  {compact?<p className="patline">{fields.slice(0,2).map(([,v],i)=><b key={i}>{i?' · ':''}{v}</b>)}{fields.slice(2).map(([k,v])=><span key={k}> · {k} <b>{v}</b></span>)}</p>
   :<dl className="pat">{fields.map(([k,v,c])=><div key={k} className={c}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
 </>;
}
function Foot({p,page,pages,note,venous,slim}:{p:Inputs;page:number;pages:number;note?:React.ReactNode;venous?:boolean;slim?:boolean}){
 const pno=<div className="pno">{p.surname.trim()||'—'} · № {p.historyNumber.trim()||'—'} · {formatDate(p.sheetDate)} · лист {page} из {pages}</div>;
 // Лицевая сторона: только номер листа, место внизу отдано строкам для назначений. Подписи — на обороте.
 if(slim)return <div className="foot slim">{pno}</div>;
 return <div className="foot"><div className="note">{note}</div>{pno}<div className="sig">{venous&&<span>Венозный доступ</span>}<span>Врач</span><span>Медицинская сестра</span></div></div>;
}

function planMarks(row:WorkingRow,hours:NurseHour[]):string[]{
 const marks=Array<string>(24).fill('');
 for(const t of row.timing){const plus=/\+1/.test(t);const hh=Number(t.slice(0,2));const i=hours.findIndex(x=>Number(x.time.slice(0,2))===hh&&x.nextDay===plus);if(i>=0)marks[i]='↓';}
 return marks;
}
function Measure({kind,value}:{kind:'v'|'r';value:string}){
 const size=value.length>=9?' xs':value.length>5?' sm':'';
 return <td className={kind+size}>{value}</td>;
}
function OrderRow({row,hours,compact,continuous,dense}:{row:WorkingRow;hours:NurseHour[];compact?:boolean;continuous?:boolean;dense?:boolean}){
 const text=rowText(row,compact);const marks=row.marks||planMarks(row,hours);
 if(dense&&row.brief&&row.dose)return <tr className={'row med dense'+(continuous?' cont':'')} data-row-id={row.id}><td className="d">{row.courseDay??''}</td><td className="n"><b>{row.label}</b> <b>{row.dose}</b> · {emphMl(row.brief.replace(/\n/g,' · '))}{row.preparation&&<> · <i>{row.preparation}</i></>}</td><Measure kind="v" value={row.volume}/><Measure kind="r" value={row.rate}/>{hours.map(x=><td key={x.index} className={hourClass(x,marks[x.index]?(row.marks?'feed':'plan'):'')}>{marks[x.index]||''}</td>)}</tr>;
 return <tr className={'row'+(compact?' med':'')+(continuous?' cont':'')+(!compact&&!row.recipe&&lines(text)>=3?' tall':'')} data-row-id={row.id}><td className="d">{row.courseDay??''}</td><td className={'n'+(compact?' c':'')}>{row.brief&&row.dose?<b className="one"><span>{row.label}</span><span>{row.dose}</span></b>:inlineRecipe(row)?<b className="one"><span>{row.label}</span><span>{row.recipe![0][1]}</span></b>:<b>{row.label}</b>}{row.recipe&&!inlineRecipe(row)&&!row.brief&&<dl className="rx">{row.recipe.map(([k,v],i)=><div key={i}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}{text&&<p className={row.brief?'brief':undefined}>{row.brief?emphMl(text):text}</p>}{row.preparation&&<p className="prep">{row.preparation}</p>}</td><Measure kind="v" value={row.volume}/><Measure kind="r" value={row.rate}/>{hours.map(x=><td key={x.index} className={hourClass(x,marks[x.index]?(row.marks?'feed':'plan'):'')}>{marks[x.index]||''}</td>)}</tr>;
}
function BlankRow({hours,label}:{hours:NurseHour[];label?:string}){return <tr className="blank"><td className="d"/><td className="n">{label}</td><td className="v"/><td className="r"/>{hours.map(x=><td key={x.index} className={hourClass(x)}/>)}</tr>;}

export function NurseSheet({p,r,header}:{p:Inputs;r:Result;header:PatientHeader}){
 const ready=r.valid&&header.valid;const hours=buildNurseHours(p.start);const w=buildWorkingRows(p,r);
 const infusion=[...w.infusion,...w.support.filter(row=>row.kind!=='enteral')];
 // Препараты всегда одной строкой с широкой колонкой названия: один вид листа для всех пациентов, второй лист только когда не входят и так.
 const dense=true;const fronts=paginate(infusion,w.medication,true);
 const total=fronts.length+1;const nameW=DENSE.name;
 const kg=r.kg;const en=r.enteralNutrition;
 const show=(x:number|null|undefined,d=1)=>f(r.valid?x:null,d);
 const ml=(value:number|null|undefined)=>volumeNumber(r.valid?value:null);
 const enteralTotal=r.enteralMl!==null&&r.enteralExtraFluid!==null?r.enteralMl+r.enteralExtraFluid:null;
 const byWeight=(ml:number|null)=>show(ml!==null&&r.kgToday?ml/r.kgToday:null,1);
 const summary:[string,React.ReactNode][]=[
  ['Получит за сутки',<>{ml(r.allFluid)} мл <small>{show(r.receivedPerKg,1)} мл/кг</small></>],
  ['В/в',<>{ml(r.ivTotal)} мл <small>{byWeight(r.ivTotal)} мл/кг</small></>],
  ['Энтерально',<>{ml(enteralTotal)} мл <small>{byWeight(enteralTotal)} мл/кг</small></>],
  r.valid&&r.noBase
   ?['Без базы',r.shortfallMl?<small>До плана {ml(r.shortfallMl)} мл</small>:<>0 мл</>]
   :['Основной раствор',<>{ml(r.base)} мл <small>{show(r.mainLinePercent,2)} %</small></>],
  ['Глюкоза общ. / в/в',<>{f(numeric(p.gir),1)} / {show(r.girIv,1)} <small>мг/кг/мин · {show(r.glucoseGrams,2)} г</small></>],
  ['Белок всего · АК в/в',<>{show(r.proteinPlan.achievedPerKg,1)} · {show(r.proteinPlan.requiredIvPerKg,1)} <small>г/кг</small></>],
  ['Жиры в/в',<>{show(kg&&r.fatGrams!==null?r.fatGrams/kg:null,1)} <small>г/кг · {show(r.fatGrams,2)} г</small></>],
  [r.energy.legacy?'Ккал без в/в АК':'Энергия питания',r.energy.missingLipid?<small>Уточнить эмульсию</small>:<>{show(r.energy.perKg,r.energy.legacy?0:1)} <small>ккал/кг · <span>{show(r.energy.totalKcal,r.energy.legacy?0:1)} ккал</span></small></>],
 ];
 const continuous=(row:WorkingRow)=>{const m=p.medicines.find(x=>x.id===row.medicineId);const d=m&&drugs.find(x=>x.id===m.drug);return d?.kind==='continuous';};
 const feeds=w.support.filter(x=>x.kind==='enteral');
 const feedMarks=feeds[0].marks??feedingMarks(p.feeds,p.start);
 const extraRows=(p.extraFeeds??[]).map((row,i)=>({row,res:en.rows[i],print:feeds[i+1]}));
 // Диурез и положение считают с 09:00 по трёхчасовым интервалам: 09–12, 12–15 … 06–09.
 const every3=hours.filter(x=>x.index%3===1);
 const labRows=['pH','pCO₂, мм рт. ст.','pO₂, мм рт. ст.','BE, ммоль/л','HCO₃⁻, ммоль/л','Лактат, ммоль/л','Na⁺','K⁺','Ca²⁺','Cl⁻','Hb, г/л','Ht, %','MetHb, %','Билирубин','Глюкоза, ммоль/л'];
 const respRows=['Режим','FiO₂, %','Flow, л/мин','PIP, см H₂O','PEEP, см H₂O','MAP, см H₂O','Частота, /мин','Ti, с','Vt, мл','etCO₂'];
 const obs=(title:string,rows:string[])=><div><h2>{title}<small>время и значения по факту</small></h2><table className="obs"><colgroup><col className="l"/>{Array.from({length:8},(_,i)=><col key={i}/>)}</colgroup><tbody><tr className="t"><th scope="row">Время</th>{Array.from({length:8},(_,i)=><td key={i}/>)}</tr>{rows.map(l=><tr key={l}><th scope="row">{l}</th>{Array.from({length:8},(_,i)=><td key={i}/>)}</tr>)}</tbody></table></div>;
 return <article className="nurse-sheet" data-ready={ready}>
  {fronts.map((page,index)=><section key={index} className="nurse-page front" aria-label={'Лист '+(index+1)}>
   <Header p={p} header={header} r={r} title="Лист интенсивной терапии" sub={'парентеральное питание · назначения · отметки выполнения'+(fronts.length>1?' · часть '+(index+1)+' из '+fronts.length:'')+(ready?'':' · ЧЕРНОВИК, расчёт не завершён')}/>
   {index===0&&<dl className="sum">{summary.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
   {page.infusion.length>0&&<><h2>Инфузии и питание<small>⁺¹ — {nextDate(p.sheetDate)} · клетки часов для отметки выполнения · «мл сутки» — объём в балансе</small></h2>
    <table className={dense?'dense':undefined}><Cols hours={hours} name={nameW}/><thead><tr><th>сут.</th><th className="n">Назначение · состав · режим</th><th>мл<br/>сутки</th><th>мл/ч</th><HourHead hours={hours}/></tr></thead><tbody>{page.infusion.map(row=><OrderRow key={row.id} row={row} hours={hours} continuous={continuous(row)} dense={dense}/>)}</tbody></table></>}
   <h2>Лекарственные назначения<small>{p.manualDrugMl!==undefined&&<>В/в препараты в балансе {ml(r.drugMl)} мл{r.drugDifference!==null&&Math.abs(r.drugDifference)>=0.005&&<> · по назначениям {ml(r.estimatedDrugMl)} мл</>} · </>}сут. курса · ↓ время введения</small></h2>
   <table className={dense?'dense':undefined}><Cols hours={hours} name={nameW}/><thead><tr><th>сут.</th><th className="n">Препарат · доза · разведение</th><th>мл<br/>сутки</th><th>мл/ч</th><HourHead hours={hours}/></tr></thead><tbody>{page.medication.map(row=><OrderRow key={row.id} row={row} hours={hours} compact continuous={continuous(row)} dense={dense}/>)}{Array.from({length:page.blanks},(_,i)=><BlankRow key={i} hours={hours} label={i===0?'Дополнительно в течение суток':undefined}/>)}</tbody></table>
   <Foot p={p} page={index+1} pages={total} slim/>
  </section>)}
  <section className="nurse-page back" aria-label="Оборот">
   <Header p={p} header={header} r={r} title="Оборот листа" sub="энтеральное питание · КОС · респираторная поддержка · диурез и положение" compact/>
   <h2>Энтеральное питание{r.valid&&<small>{!!en.fm85?.sachets&&<>Белок из FM 85 за сутки {f(fm85ProteinMg(en.fm85.sachets),0)} мг{r.enteralExtraFluid?' · ':''}</>}{r.enteralExtraFluid?<>Дополнительно {ml(r.enteralExtraFluid)} мл</>:null}{!r.enteralMl&&(r.enteralExtraFluid?' · кормление не назначено':'Кормление не назначено')}</small>}</h2>
   <table className="feed"><colgroup><col className="n" style={{width:'64mm'}}/><col className="v"/><col className="k"/>{hours.map(x=><col key={x.index}/>)}</colgroup><thead><tr><th className="n">Смесь · способ · объём на кормление</th><th>мл<br/>сутки</th><th>мл/кг</th><HourHead hours={hours}/></tr></thead><tbody>
    <FeedRow name={en.formula?.name} route={p.feedingRoute} feeds={p.feeds} hours={hours} marks={feedMarks} fm85={feeds[0].fm85}
     volume={ml(extraRows.length?en.primaryMl:r.enteralMl)} perKg={show(extraRows.length&&en.primaryMl!==null&&r.kg?en.primaryMl/r.kg:en.volumePerKg,0)}/>
    {extraRows.map(({row,res,print})=><FeedRow key={row.id} name={res?.formula?.name} route={row.route||p.feedingRoute} feeds={row.feeds} hours={hours}
     marks={print.marks??feedingMarks(row.feeds,p.start)} fm85={print.fm85} volume={ml(res?.volumeMl??null)} perKg={show(res?.volumeMl!=null&&r.kg?res.volumeMl/r.kg:null,0)}/>)}
    {extraRows.length>0&&<tr><th scope="row">Энтерально всего</th><td className="v">{ml(r.enteralMl)}</td><td className="k">{show(en.volumePerKg,0)}</td>{hours.map(x=><td key={x.index} className={hourClass(x)}/>)}</tr>}
   </tbody></table>
   <div className="two">{obs('КОС и лаборатория',labRows)}{obs('Респираторная поддержка',respRows)}</div>
   <h2 className="gap">Диурез и смена положения<small>раз в 3 часа · диурез в мл, положение буквой: С спина · Л левый бок · П правый бок · Ж живот</small></h2>
   <table className="diur"><colgroup><col className="l"/>{every3.map(x=><col key={x.index}/>)}<col className="sum"/></colgroup><thead><tr><th className="n">Показатель</th>{every3.map(x=><th key={x.index} className={x.nextDay?'d1':undefined}>{x.time.slice(0,2)}{x.nextDay&&<sup>+1</sup>}–{String((Number(x.time.slice(0,2))+3)%24).padStart(2,'0')}</th>)}<th>за сутки</th></tr></thead><tbody>{['Диурез, мл','Смена положения'].map(l=><tr key={l}><th scope="row">{l}</th>{every3.map(x=><td key={x.index} className={x.time.startsWith('00:')?'d0':undefined}/>)}<td/></tr>)}</tbody></table>
   <h2 className="gap">Заметки<small>динамика, консультации, манипуляции — время и подпись</small></h2>
   <div className="notes" aria-label="Заметки"/>
   <Foot p={p} page={total} pages={total} note={<>Баланс за сутки: в/в фактически ______ мл · энтерально ______ мл · диурез ______ мл · масса утром ______ г</>}/>
  </section>
 </article>;
}
