import {preparationDisplay} from '../lib/medicine-display.ts';
import {volumeNumber,doseNumber,medicineNumber,rateNumber,medicationRateNumber,pumpImpact,formatDose,formatConcentration,doseDisplay} from '../lib/format.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {calculate,example,newMedicine} from '../lib/tpn.ts';
import {buildNurseRows} from '../lib/nurse-sheet.ts';
import {buildWorkingRows} from '../lib/nurse-working-sheet.ts';

// Синтетические проверки вывода. Пример с бензоатом воспроизводит проблемную запись
// для проверки точности вывода и не является схемой введения.
const near=(actual,expected)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<1e-10,`${actual} ≠ ${expected}`);
const small=/0,1\s*мл/;
function sheet(drug,changes={},weightToday='1347'){
 const medicine={...newMedicine(drug,'test'),dose:'5',interval:'24',first:'08:00',volume:'2',...changes};
 const p={...example(),weight:'1347',weightToday,sheetDate:'2026-10-06',medicines:[medicine]};
 const before=structuredClone(p);
 const r=calculate(p);
 assert.ok(r.valid,r.errors.join(' · '));
 const resultBefore=structuredClone(r);
 const full=buildNurseRows(p,r);
 const {infusion,medication}=buildWorkingRows(p,r);
 const compact=[...infusion,...medication];
 assert.deepEqual(p,before);
 assert.deepEqual(r,resultBefore);
 const row=compact.find(x=>x.id==='test'),detail=full.find(x=>x.id==='test');
 assert.ok(row&&detail);
 assert.equal(row.volume,detail.volume);
 assert.equal(row.rate,detail.rate);
 return {med:r.medicines[0],row,detail,load:compact.find(x=>x.kind==='loading'),loadDetail:full.find(x=>x.kind==='loading')};
}

test('Печать • бензоат 200 мг/мл в/в сохраняет форму и дозу, печатает только конечный объём',()=>{
 const {med,row,detail}=sheet('analeptic-kofein-benzoat-na-20',{route:'в/в'});
 near(med.doseMg,6.735);near(med.stockMl,0.033675);near(med.solventMl,1.966325);
 assert.match(row.label,/бензоат.*200\s*мг\/мл/i);
 assert.equal(row.dose,'6,7 мг');
 assert.match(row.brief,/Конечный объём 2 мл/);
 assert.doesNotMatch(row.brief,/проверь|сверить|набирать|предупреждение|0,1 мл/i);
 assert.match(row.brief,/NaCl 0,9%/);
 assert.doesNotMatch(row.brief,/0,03(?:3675)?\s*мл/);
 assert.doesNotMatch(detail.details.join(' '),/0,03\s*мл/);
 assert.match(detail.details.join(' '),/6,7\s*мг/);
 assert.equal(row.volume,'2');
});

test('Печать • цитрат 20 мг/мл остаётся отдельно от бензоата при той же введённой дозе',()=>{
 const {med,row}=sheet('ph-caffeine-citrate',{route:'в/в (за 30 мин)'});
 near(med.doseMg,6.735);near(med.stockMl,0.33675);
 assert.match(row.label,/цитрат.*20\s*мг\/мл/i);
 assert.equal(row.dose,'6,7 мг');
 assert.match(row.brief,/Исх. 20 мг\/мл · NaCl 0,9% до 2 мл/);
 assert.doesNotMatch(row.brief,/0,3\d*\s*мл/);
 assert.doesNotMatch(row.brief,small);
 assert.equal(row.rate,'4');assert.equal(row.volume,'2');
});

test('Флуконазол и спиронолактон • при 1320 г разовые 3 мг/кг дают 3,96 мг до округления',()=>{
 for(const [drug,route] of [['antifungal-flukonazol','в/в'],['other-cpironolakton','per os']]){
  const changes={dose:'3',unit:'мг/кг',volume:'',route};
  const {med,row,detail}=sheet(drug,changes,'1320');
  near(med.doseAmount,3.96);near(med.doseMg,3.96);
  assert.equal(row.dose,'4 мг');
  assert.match(row.brief,/3 мг\/кг/);
  assert.match(detail.details[0],/3 мг\/кг → 4 мг на введение/);
  if(drug==='antifungal-flukonazol')near(med.stockMl,1.98);
  const control=sheet(drug,{...changes,dose:'4'},'1320');
  near(control.med.doseAmount,5.28);
  assert.equal(control.row.dose,'5,3 мг');
 }
});

test('Печать • разовая доза и суточный объём неразведённого препарата используют массу сегодня',()=>{
 const {med,row}=sheet('antifungal-flukonazol',{dose:'3',volume:''},'1390');
 near(med.doseMg,4.17);near(med.stockMl,2.085);near(med.fluidVolume,2.085);
 assert.equal(row.dose,'4,2 мг');assert.equal(row.volume,'2,1');assert.equal(row.preparedVolume,'2,1');
 assert.doesNotMatch(row.brief,/2,085\s*мл/);assert.match(row.brief,/без разведения/i);
});

test('Печать • непрерывная инфузия сохраняет 0,25 мл/ч и отделяет содержимое шприца от введённого объёма',()=>{
 const {med,row}=sheet('dopamine',{volume:'12',pump:'0.25',hours:'12'});
 near(med.rate,0.25);near(med.syringeHours,48);near(med.fluidVolume,3);
 assert.equal(row.rate,'0,25');assert.equal(row.volume,'3');assert.equal(row.preparedVolume,'12');
 assert.match(row.dose,/мг в шприце/);assert.doesNotMatch(row.dose,/мг\/сут/);
 assert.match(row.brief,/0,25\s*мл\/ч/);assert.doesNotMatch(row.brief,/0,3\s*мл\/ч/);
});

test('Печать • для малого объёма нагрузки выводится только конечный объём',()=>{
 const {med,row,load,loadDetail}=sheet('ampsul',{stock:'100',dose:'37.5',loading:true,loadingDose:'5',
  loadingFirst:'09:00',loadingHours:'0.5',loadingVolume:'1',loadingSource:'Тест формата'});
 near(med.loadingMg,6.735);near(med.fluidVolume,3);
 assert.doesNotMatch(row.brief,small);assert.equal(row.volume,'2');
 assert.equal(load.dose,'6,7 мг');assert.match(load.brief,/5 мг\/кг/);assert.match(load.brief,/Конечный объём 1 мл/);assert.doesNotMatch(load.brief,/0,06735|сверить|предупреждение/i);
 assert.equal(load.volume,'1');assert.equal(loadDetail.volume,'1');
 assert.equal(load.rate,'2');assert.deepEqual(load.timing,['09:00']);
});

test('Печать • кратные десятым объёмы и расписание остаются без лишних знаков',()=>{
 const {row}=sheet('antifungal-flukonazol',{dose:'4',volume:'3',route:'в/в (за 30 мин)',interval:'12'},'1200');
 assert.equal(row.dose,'4,8 мг');assert.match(row.brief,/2,4\s*мл/);assert.doesNotMatch(row.brief,small);
 assert.equal(row.volume,'6');assert.equal(row.rate,'6');assert.deepEqual(row.timing,['08:00','20:00']);
});

test('Печать • пропуск по курсу сохраняет нулевой баланс и дату следующего введения',()=>{
 const {med,row}=sheet('antifungal-flukonazol',{dose:'3',volume:'',interval:'72',startDate:'2026-10-05'});
 assert.equal(med.skipToday,true);assert.equal(med.nextDoseDate,'2026-10-08');
 assert.equal(row.volume,'0');assert.deepEqual(row.timing,[]);
 assert.match(row.brief,/пропуск/i);assert.match(row.brief,/08\.10/);assert.doesNotMatch(row.brief,small);
});

test('Печать • граница 0,1 мл, десятичная запятая и изменение исходной концентрации',()=>{
 const at=sheet('ampsul',{dose:'10',stock:'100'},'1000');
 assert.match(at.row.brief,/0,1 мл из 100 мг\/мл/);
 assert.doesNotMatch(at.row.brief,/Конечный объём/);
 const below=sheet('ampsul',{dose:'9,99',stock:'100'},'1000');
 assert.match(below.row.brief,/Конечный объём 2 мл/);
 assert.doesNotMatch(below.row.brief,/0,0999 мл/);
 const changed=sheet('ampsul',{dose:'9,99',stock:'10'},'1000');
 assert.equal(changed.row.dose,'10 мг');
 assert.match(changed.row.brief,/Исх. 10 мг\/мл · NaCl 0,9% до 2 мл/);
 assert.doesNotMatch(changed.row.brief,/0,999 мл|1 мл из/);
});
test('Печать • длительность шприца и инфузии раздельны, предупреждение о шаге помпы сохраняется',()=>{
 const {row}=sheet('dopamine',{volume:'12',pump:'0.25',hours:'12'});
 assert.match(row.brief,/инфузия 12 ч · шприц на 48 ч/);
});
test('Расчёт • карточка хранит точный объём без записи в печатную инструкцию',()=>{
 const m={...newMedicine('analeptic-kofein-benzoat-na-20','med'),route:'в/в',volume:'2',interval:'24',dose:'5'};
 const r=calculate({...example(),weight:'1347',medicines:[m]});
 const info=preparationDisplay(m,r.medicines[0]);
 near(info.ml,0.033675);
 assert.equal(info.math,'Расчёт при 200 мг/мл · < 0,1 мл');
 assert.equal(info.small,true);
});

test('Объёмы • не более десятых, без потери малых значений и с точной настройкой помпы',()=>{
 for(const [input,expected] of [
  [null,'—'],[undefined,'—'],[NaN,'—'],[Infinity,'—'],[-1,'—'],[0,'0'],
  [1e-8,'< 0,1'],[0.033675,'< 0,1'],[0.0999,'< 0,1'],[0.1,'0,1'],
  [0.3-0.2,'0,1'],[0.1+0.2,'0,3'],[0.25,'0,3'],[0.15-Number.EPSILON/8,'0,2'],
  [0.33675,'0,3'],[0.4875,'0,5'],[2.0205,'2'],[2.085,'2,1'],[12,'12'],
 ])assert.equal(volumeNumber(input),expected,String(input));
 assert.equal(doseNumber(0.4875,'мл'),'0,5');
 assert.equal(doseNumber(0.4875,'мг'),'0,5');
 assert.equal(medicineNumber(0.033675),'0,033675');
 assert.equal(rateNumber(0.25),'0,3');
});

test('Карточка • флуконазол при массе 1347 г, на печати сохраняется конечный объём',()=>{
 const changes={dose:'3',volume:'2,1',route:'в/в'};
 const {med,row,detail}=sheet('antifungal-flukonazol',changes);
 const info=preparationDisplay({...newMedicine('antifungal-flukonazol','test'),...changes},med);
 near(med.stockMl,2.0205);near(med.solventMl,0.0795);
 assert.equal(info.math,'Расчёт при 2 мг/мл · 2 мл');
 assert.equal(row.dose,'4 мг');assert.match(row.brief,/до 2,1 мл/);
 assert.doesNotMatch(JSON.stringify([row,detail]),/2,0205 мл|0,0795 мл|2 мл из/);
});

test('Нагрузка • при половине деления не печатаются два округлённых компонента',()=>{
 const changes={stock:'100',dose:'25',loading:true,loadingDose:'25',loadingFirst:'09:00',
  loadingHours:'0.5',loadingVolume:'2',loadingSource:'Тест формата'};
 const {med,row,load,detail,loadDetail}=sheet('ampsul',changes,'1000');
 const m={...newMedicine('ampsul','test'),...changes};
 near(med.stockMl,0.25);near(med.solventMl,1.75);
 assert.equal(preparationDisplay(m,med,true).math,'Расчёт при 100 мг/мл · 0,3 мл');
 for(const line of [row,load]){
  assert.equal(line.dose,'25 мг');
  assert.match(line.brief,/Исх. 100 мг\/мл · NaCl 0,9% до 2 мл/);
 }
 assert.doesNotMatch(JSON.stringify([row,load,detail,loadDetail]),/0,25 мл|1,75 мл|0,3 мл|1,8 мл/);
 const exact=sheet('ampsul',{...changes,loadingDose:'30'},'1000');
 assert.match(exact.load.brief,/0,3 мл из 100 мг\/мл/);
});

test('Печать • состав основной линии и объёмы в обеих формах совпадают с карточкой',()=>{
 const p={...example(),weight:'1347',kcl:'0.5',magnesium:'0.01',insulin:'0.03'};
 const r=calculate(p);assert.ok(r.valid,r.errors.join(' · '));
 const before=structuredClone(r),full=buildNurseRows(p,r),{infusion}=buildWorkingRows(p,r);
 const base=infusion.find(row=>row.kind==='base');
 const quantities=Object.fromEntries(base.recipe);
 assert.equal(quantities['Ca глюконат 10% · 2 мл/кг'],'2,7 мл');
 assert.equal(quantities['MgSO₄ 25% · 0,01 мл/кг'],'< 0,1 мл');
 assert.equal(quantities['KCl 4% · 0,5 ммоль/кг'],volumeNumber(r.electrolytes.kclMl)+' мл');
 assert.match(full[0].details.join(' '),/2,7 мл/);
 assert.match(full[0].details.join(' '),/MgSO₄ 25% < 0,1 мл/);
 assert.equal(base.volume,volumeNumber(r.base));
 assert.ok(infusion.find(row=>row.kind==='insulin').instruction.includes(medicineNumber(r.insulinUnits)+' Ед/сут'));
 assert.deepEqual(r,before);
});

test('Печать • назначение в мл/кг не заменяется приблизительным объёмом',()=>{
 const {row,med}=sheet('other-vit-e-10',{route:'per os',volume:'',unit:'мл/кг',dose:'0,1'});
 near(med.doseAmount,0.1347);
 assert.equal(row.dose,'0,1 мл/кг');
 assert.match(row.instruction,/0,1 мл\/кг на введение/);
});

test('Один знак в карточке и на печати, расчёт по массе сегодня сохраняет точность',()=>{
 for(const [drug,dose,amount,shown,concentration] of [
  ['analeptic-kofein-benzoat-na-20','5',8.025,'8 мг','4 мг/мл'],
  ['ampsul','37.5',60.1875,'60,2 мг','30,1 мг/мл'],
  ['netil','3',4.815,'4,8 мг','2,4 мг/мл'],
 ]){
  const {med,row,detail}=sheet(drug,{dose,volume:'2',route:'в/в'},'1605');
  near(med.doseAmount,amount);near(med.concentration,amount/2);
  assert.equal(formatDose(med.doseAmount,med.doseLabel),shown);
  assert.equal(formatConcentration(med.concentration),concentration);
  assert.equal(row.dose,shown);
  assert.ok(row.brief.includes(dose.replace('.',',')+' мг/кг'));
  assert.ok(detail.details.join(' ').includes(concentration));
  assert.doesNotMatch(row.instruction,/\d+,\d{2,} мг/);
 }
});

test('Малые количества и введённые параметры не подменяются округлённым значением',()=>{
 assert.equal(formatDose(0.01235),'12,4 мкг');
 assert.equal(formatConcentration(0.0005),'0,5 мкг/мл');
 assert.equal(formatDose(0.123,'мг',true),'0,123 мг');
 assert.equal(formatDose(0.098),'98 мкг');
 assert.equal(formatDose(0.098,'мкг'),'0,098 мкг');
 assert.equal(formatConcentration(0.098),'98 мкг/мл');
 assert.equal(formatDose(0.6),'0,6 мг');
 assert.equal(formatDose(23.05),'23,1 мг');
 assert.equal(rateNumber(72.4/24),'3');
 assert.equal(rateNumber(5/24),'0,2');
 assert.equal(rateNumber(1.23,true),'1,23');
 assert.equal(rateNumber(0.05),'< 0,1');
 assert.equal(medicationRateNumber(0.05,true),'0,05');
 assert.equal(medicationRateNumber(0.25),'0,25');
 assert.equal(rateNumber(0.25),'0,3');
 const {row}=sheet('dopamine',{volume:'12',pump:'1.23',hours:'12'});
 assert.equal(row.rate,'1,23');
 assert.match(row.brief,/1,23 мл\/ч/);
});

test('Печать • состав 21,2 мл и скорость без знака приближения',()=>{
 const p={...example(),weight:'2780',weightToday:'2780',fluid:'140',manualDrugMl:'0',lowSolution:'glucose',
  lowGlucose:'5',highGlucose:'10',enteralMode:'feeds8',feeds:Array(8).fill('46'),formulaId:'prenan',
  gir:'7.4',aa:'0',fat:'0',calciumMlPerKg:'0',heparin:'0',medicines:[]};
 const r=calculate(p);
 assert.ok(r.valid,r.errors.join(' · '));
 near(r.base,21.2);near(r.baseRate,21.2/24);
 const full=buildNurseRows(p,r),work=buildWorkingRows(p,r);
 for(const rows of [full,work.infusion]){
  const base=rows.find(row=>row.kind==='base');
  assert.equal(base.volume,'21,2');
  assert.equal(base.rate,'0,9');
 }
 const recipe=Object.fromEntries(work.infusion.find(row=>row.kind==='base').recipe);
 assert.equal(recipe['Глюкоза 5%'],'2 мл');
 assert.equal(recipe['Глюкоза 10%'],'19,2 мл');
 assert.doesNotMatch(JSON.stringify([full,work]),/≈/);
});

test('Печать • округление сохраняет исходную дозу без префикса, включая нагрузочную',()=>{
 assert.deepEqual(doseDisplay(8.025),{text:'8 мг',rounded:true});
 assert.deepEqual(doseDisplay(8),{text:'8 мг',rounded:false});
 const {row,load,detail,loadDetail}=sheet('ampsul',{stock:'100',dose:'37.5',loading:true,
  loadingDose:'5',loadingFirst:'09:00',loadingHours:'0.5',loadingVolume:'1',loadingSource:'Тест формата'});
 assert.match(row.brief,/37,5 мг\/кг/);
 assert.match(load.brief,/5 мг\/кг/);
 assert.doesNotMatch(JSON.stringify([row,load,detail,loadDetail]),/≈/);
 assert.equal(volumeNumber(0.04),'< 0,1');
});

test('Аминовен • десятые на экране и в обоих листах, суточный объём и длительность без округления',()=>{
 for(const [aa,aaPercent,ml,display,impact] of [
  ['0.5','10',5,'0,2','При 0,2 мл/ч за 24 ч выйдет 4,8 мл'],
  ['0.8','10',8,'0,3','При 0,3 мл/ч за 24 ч выйдет 7,2 мл'],
  ['0.8','12.5',6.4,'0,3','При 0,3 мл/ч объёма хватит на 21 ч 20 мин'],
  ['0.6','10',6,'0,3','При 0,3 мл/ч объёма хватит на 20 ч'],
  ['0.1','10',1,'< 0,1','Скорость ниже шага помпы 0,1 мл/ч'],
 ]){
  const p={...example(),weight:'1000',weightToday:'1000',aa,aaPercent,aaHours:'24',fat:'0',lowGlucose:'5',highGlucose:'40',manualDrugMl:'0',medicines:[]};
  const r=calculate(p);
  assert.ok(r.valid,r.errors.join(' · '));
  near(r.aaMl,ml);near(r.aaRate,ml/24);near(r.allFluid,120);
  assert.equal(rateNumber(r.aaRate),display);
  const detailed=buildNurseRows(p,r).find(row=>row.kind==='amino');
  const working=buildWorkingRows(p,r).infusion.find(row=>row.kind==='amino');
  for(const row of [detailed,working]){
   assert.equal(row.rate,display);assert.equal(row.volume,volumeNumber(ml));
  }
  assert.ok(working.detail.includes(impact),working.detail);
  assert.doesNotMatch(JSON.stringify([working,detailed,r.warnings]),/≈|\d+,\d{2,}\s*мл\/ч|вместо 0,\d{2,}/);
  near(r.aaRate,ml/24);near(r.allFluid,120);
 }
});

test('Питание • расчёт с паузами, малые скорости и погрешность на границе шага',()=>{
 const p={...example(),weight:'1000',aa:'0.5',aaPause:'on',aaHours:'24',fat:'0',lowGlucose:'5',highGlucose:'40'};
 const r=calculate(p);
 assert.ok(r.valid,r.errors.join(' · '));
 near(r.aaInfusionHours,22);near(r.aaRate,5/22);
 const row=buildWorkingRows(p,r).infusion.find(x=>x.kind==='amino');
 assert.equal(row.rate,'0,2');
 assert.match(row.detail,/При 0,2 мл\/ч за 22 ч выйдет 4,4 мл/);
 assert.equal(pumpImpact(0.5,12,24),'');
 assert.equal(pumpImpact(0,0,24),'');
 assert.equal(pumpImpact(null,5,24),'');
 assert.equal(rateNumber(0.1+0.15-Number.EPSILON/8),'0,3');
 assert.equal(rateNumber(0.1-Number.EPSILON/16),'0,1');
 assert.equal(rateNumber(0.0999),'< 0,1');
 assert.equal(rateNumber(0.0001),'< 0,1');
 assert.equal(rateNumber(0),'0');
 assert.equal(rateNumber(null),'—');
 assert.equal(rateNumber(0.25,true),'0,25');
});
