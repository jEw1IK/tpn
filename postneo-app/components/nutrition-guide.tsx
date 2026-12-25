import {formatNumber as f} from '@/lib/format';
import {energyContext,gaExamples,pnTargets} from '@/lib/energy-guide';
import {fm85ProteinMg,type Inputs,type EnteralResult} from '@/lib/tpn';

const items=[['Белки','proteinG'],['Жиры','fatG'],['Углеводы','carbohydrateG']] as const;

export function FeedFacts({en,onGuide}:{en:EnteralResult;onGuide?:()=>void}){
 const ok=en.daily!==null && en.issues.every(x=>x.field==='weight');
 return <section className="ep-facts" aria-label="Из энтерального питания">
  <div className="ep-caption"><b>Из кормлений за сутки</b>{onGuide&&<button type="button" onClick={onGuide}>Калорийность</button>}</div>
  {!ok?<p role="status">Уточните смесь и объёмы кормлений. Сумма БЖУ пока неизвестна.</p>:
  <>
   <table aria-live="polite">
    <thead><tr><th>Из ЭП</th><th>За сутки</th><th>На кг в сутки</th></tr></thead>
    <tbody>{items.map(([name,key])=><tr key={key}><th scope="row">{name}</th><td>{f(en.daily?.[key],2)} г</td><td>{en.perKg?f(en.perKg[key],2)+' г/кг':'—'}</td></tr>)}</tbody>
    <tfoot><tr><th scope="row">Энергия</th><td>{f(en.daily?.energyKcal,1)} ккал</td><td>{en.perKg?f(en.perKg.energyKcal,1)+' ккал/кг':'—'}</td></tr></tfoot>
   </table>
   {en.fm85&&<p className="fm-total"><span>В том числе белок FM 85</span> <b>{fm85ProteinMg(en.fm85.sachets)} мг/сут</b></p>}
   {!en.perKg?<p>Для расчёта на кг нужна масса для счёта.</p>:!!en.volumeMl&&<p>{en.counted?'БЖУ кормлений учтены при расчёте ПП.':'Трофическое питание. БЖУ показаны без вычета из ПП.'}</p>}
  </>}
 </section>;
}

export function EnergyGuide({p}:{p:Inputs}){
 const ctx=energyContext(p);
 const cur=(match:boolean)=>match?'cur':undefined;
 return <div className="energy-guide">
  <div className="eg-top">
   <strong>Энергия · ккал/кг/сут</strong>
   <span>{ctx.ga===null?'Уточните ГВ при рождении':'ГВ при рождении '+ctx.ga+' нед'+(p.gestationDays&&p.gestationDays!=='0'?' '+p.gestationDays+' дн':'')} · {ctx.day===null?'уточните сутки жизни':ctx.day+'-е сутки'}</span>
  </div>
  <h3>Парентеральное питание</h3>
  <table className="rt"><thead><tr><th>Этап</th><th className={cur(ctx.pre===true)}>&lt; 37 нед</th><th className={cur(ctx.pre===false)}>37–41 нед</th></tr></thead>
   <tbody>{pnTargets.map(row=><tr key={row.label}><td>{row.label}</td><td className={cur(ctx.pre===true)}>{row.pre}</td><td className={cur(ctx.pre===false)}>{row.term}</td></tr>)}</tbody>
  </table>
  <p>КР РФ по РДС, 2025. Эти ориентиры относятся к ПП. В сводке листа показана сумма ЭП и ПП, включая в/в аминокислоты. В старых подписанных листах сохранён прежний расчёт.</p>
  <h3>Полное ПП · сутки начала</h3>
  <table className="rt"><thead><tr><th>Сутки жизни</th><th>Ориентир NICE для обеих групп</th></tr></thead>
   <tbody>
    <tr className={cur(ctx.early===true)}><td>1–4-е</td><td>Старт 40–60, затем постепенно до 75–120, например за 4 дня</td></tr>
    <tr className={cur(ctx.early===false)}><td>С 5-х</td><td>При начале ПП с 5-х суток 75–120</td></tr>
   </tbody>
  </table>
  <p>Сутки жизни и день ПП могут различаться. Для продолжающегося ПП ориентируйтесь на этап и переносимость. У тяжёлых доношенных и после операции старт ближе к нижней границе.</p>
  <details><summary>Пример по суткам ПП · масса при рождении &gt; 1500 г</summary>
   <p>Энергия конкретных схем с глюкозой 12,5 % и липидами SMOF, ккал/кг/сут. Пример для первого месяца жизни при начале ПП с рождения. У детей с массой при рождении ≤ 1500 г эти таблицы не применяют.</p>
   <table className="rt"><thead><tr><th>Сутки ПП</th><th>&lt; 37 нед</th><th>37–41 нед</th></tr></thead>
    <tbody>{[[50,50],[62,62],[81,81],[92,81],[106,81]].map(([pre,term],i)=><tr key={i}><td>{i+1}</td><td>{pre}</td><td>{term}</td></tr>)}</tbody>
   </table>
   <a href="https://www.rightdecisions.scot.nhs.uk/media/blgjfrec/scrh-pn-guidelines-appendices-final-july-2025.pdf#page=8" target="_blank" rel="noreferrer">NHS Scotland, 2025 · примеры 7 и 10</a>
  </details>
  <h3>Энтеральное питание</h3>
  <div className={'eg-en'+(ctx.espghanGroup?' eligible':'')}><b>115–140 ккал/кг/сут</b>Для большинства стабильных растущих недоношенных с массой при рождении менее 1800 г на полном ЭП (ESPGHAN).{ctx.espghanGroup&&<span>ГВ и масса при рождении входят в эту группу. Оцените этап питания и рост.</span>}</div>
  <p>При смешанном питании по мере роста ЭП уменьшают энергию ПП. Целевые диапазоны не складывают.</p>
  <details><summary>ЭП по неделям гестации · расчётная модель</summary>
   <p>Теоретические оценки по группам ГВ из CPQCC. Они не задают суточный график после рождения и не учитывают восполнение дефицита роста. Для глубоко недоношенных при выписке и после неё эта таблица неприменима.</p>
   <table className="rt"><thead><tr><th>ГВ, недели</th><th>ккал/кг/сут</th></tr></thead><tbody>{gaExamples.map(([label,value])=><tr key={label}><td>{label}</td><td>{value}</td></tr>)}</tbody></table>
  </details>
  <details><summary>Источники и методика подсчёта</summary>
   <p>Энергия за сутки равна сумме всех кормлений и парентерального питания. Ккал/кг считаются по массе для расчёта. Энергия трофических кормлений входит в итог даже при отключённом вычете их БЖУ из ПП.</p>
   <p>В/в аминокислоты и глюкоза дают по 4 ккал/г. Учитывается рассчитанная в/в часть после вычета ЭП. Отдельно добавляется глюкоза проводника 5 или 10 % и расчётная энергия Дипептивена 20 % (0,8 ккал/мл). Калории лекарств, их растворителей, витаминных добавок и жидкости без указанного состава не включены.</p>
   <p>В КР для жиров указан диапазон 9,25–10 ккал/г. Для готовой эмульсии используем энергию на мл по инструкции с учётом её состава. Объём Виталипида исключён из объёма эмульсии. Сверяйте с инструкцией к конкретному препарату.</p>
   <a href="https://medi.ru/instrukciya/lipoplyus-20_20897/" target="_blank" rel="noreferrer">Липоплюс 20 % · 1,91 ккал/мл</a>
   <a href="https://www.fresenius-kabi.com/content/dam/fresenius-kabi/nz/products/product-documents/parenteral-nutrition/SMOFlipid_Datasheet.pdf.coredownload.inline.pdf#page=1" target="_blank" rel="noreferrer">СМОФлипид 20 % · 2 ккал/мл</a>
   <a href="https://www.fresenius-kabi.com/content/dam/fresenius-kabi/ca/products/product-documents/medical-nutrition/pn-products-intralipid_/Intralipid-PM-ENG-100825.pdf.coredownload.inline.pdf#page=2" target="_blank" rel="noreferrer">Интралипид 10 % · 1,1 ккал/мл и 20 % · 2 ккал/мл</a>
   <a href="https://www.fresenius-kabi.com/br/documents/Aminoven10Infant_Bula_Profissional.pdf#page=2" target="_blank" rel="noreferrer">Аминовен Инфант 10 % · 0,4 ккал/мл</a>
   <a href="https://www.fresenius-kabi.ru/products/parenteral-nutrition/dipeptiven/" target="_blank" rel="noreferrer">Дипептивен · состав концентрата</a>
   <a href="https://apicr.minzdrav.gov.ru/api.ashx?id=340_2&amp;op=GetClinrecPdf#page=58" target="_blank" rel="noreferrer">КР РФ, РДС новорождённых, 2025 · А3.3</a>
   <a href="https://www.ncbi.nlm.nih.gov/sites/books/NBK555677/" target="_blank" rel="noreferrer">NICE NG154 · 1.3.1–1.3.3</a>
   <a href="https://pubmed.ncbi.nlm.nih.gov/36705703/" target="_blank" rel="noreferrer">ESPGHAN 2022 · Enteral Nutrition in Preterm Infants</a>
   <a href="https://cpqcc.org/files/pdf/toolkit/Nutritional%20Support%20of%20the%20VLBW%20Infant_QI%20Toolkit_October2023_0.pdf#page=115" target="_blank" rel="noreferrer">CPQCC 2023 · модель Lapillonne</a>
  </details>
 </div>;
}
