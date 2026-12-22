import test from 'node:test';
import assert from 'node:assert/strict';
import {calculate,example,newMedicine} from '../lib/tpn.ts';
import {buildNurseRows} from '../lib/nurse-sheet.ts';
import {buildWorkingRows} from '../lib/nurse-working-sheet.ts';

test('Рабочий лист разделяет инфузии, препараты и дополнительную жидкость без изменения входа',()=>{
 const p=example(),before=structuredClone(p),r=calculate(p),resultBefore=structuredClone(r);
 const sheet=buildWorkingRows(p,r);
 assert.deepEqual(sheet.infusion.map(row=>row.kind),['base','amino','fat']);
 assert.deepEqual(sheet.medication.map(row=>row.id),['example-amp','example-net']);
 assert.deepEqual(sheet.support.map(row=>row.kind),['enteral']);
 assert.equal(sheet.support[0].volume,'0');assert.equal(sheet.support[0].instruction,'');
 assert.deepEqual(p,before);assert.deepEqual(r,resultBefore);
 for(const row of [...sheet.infusion,...sheet.medication,...sheet.support])assert.ok(row.instruction.split('\n').length<=3);
});
test('Инфузионная строка базы сохраняет видимые компоненты, кальций и заданную длительность',()=>{
 const p=example(),r=calculate(p),sheet=buildWorkingRows(p,r),base=sheet.infusion[0];
 assert.equal(base.volume,'92');assert.equal(base.rate,'≈3,8');
 // Целые и точные десятые не получают лишних нулей.
 assert.ok(base.instruction.startsWith('Глюкоза 10% 47,8 + глюкоза 20% 41,6 + электролиты 2,6 мл'),base.instruction);
 assert.ok(base.instruction.includes('Ca глюконат 10% 2,6 мл (2 мл/кг)'));
 assert.ok(base.instruction.includes('За 24 ч · глюкоза 13,1 г, 14,65% в растворе глюкозы, 14,24% в линии'),base.instruction);assert.ok(base.instruction.includes('GIR 7'));assert.ok(base.instruction.includes('гепарин 69 Ед'));
 assert.equal(base.instruction.split('\n').length,3);
 assert.equal(sheet.infusion[1].volume,'46');assert.ok(sheet.infusion[1].instruction.includes('3,54 г/кг/сут → 4,6 г'),sheet.infusion[1].instruction);
 assert.equal(sheet.infusion[2].volume,'10');assert.ok(sheet.infusion[2].instruction.includes('1,5 г/кг/сут → 2 г'),sheet.infusion[2].instruction);
});
test('Для периодического препарата полный раствор и масса на введение отделены от суточного баланса',()=>{
 const p=example();p.medicines[0].stock='100';
 const row=buildWorkingRows(p,calculate(p)).medication[0];
 assert.equal(row.volume,'4');assert.equal(row.preparedVolume,'2');assert.equal(row.rate,'4');
 assert.ok(row.instruction.startsWith('≈48,8 мг на введение'));assert.ok(row.instruction.includes('37,5 мг/кг'));
 for(const text of ['каждые 12 ч','Исх. 100 мг/мл · NaCl 0,9% до 2 мл','в/в (за 30 мин)','08:00, 20:00'])assert.ok(row.instruction.includes(text),text);
 assert.equal(row.instruction.split('\n').length,2);
 assert.equal(row.preparation,undefined);// состав раствора теперь прямо в строке назначения
 assert.deepEqual(row.timing,['08:00','20:00']);assert.equal(row.partial,false);
});
test('Все группы и непрерывные шприцы включены с заданными дозами и суточными объёмами',()=>{
 const p=example();
 for(const [drug,stock,dose] of [['dopamine','40','1'],['dobutamine','12.5','1'],['epinephrine','1','0.01'],['norepinephrine','1','0.01'],['midazolam','5','0.01'],['fentanyl','0.05','0.1']]){
  p.medicines.push({...newMedicine(drug,drug),dose,pump:'0.05',volume:'5',stock});
 }
 const r=calculate(p);assert.equal(r.valid,true);const sheet=buildWorkingRows(p,r);const rows=[...sheet.medication,...sheet.infusion.filter(row=>row.medicineId)];
 assert.deepEqual(rows.map(row=>row.medicineId),p.medicines.map(m=>m.id));assert.equal(sheet.infusion.filter(row=>row.medicineId).length,6);
 assert.deepEqual(new Set(rows.map(row=>row.group)),new Set(['antibiotic','vasoactive','sedation']));
 const dopamine=rows.find(row=>row.id==='dopamine');assert.equal(dopamine.preparedVolume,'5');assert.equal(dopamine.volume,'1,2');assert.equal(dopamine.rate,'0,05');
 assert.ok(r.warnings.some(w=>w.includes('0,05 мл/ч — меньше минимальной скорости помпы 0,1 мл/ч')),r.warnings.join('\n'));
 assert.ok(dopamine.instruction.startsWith('7,8 мг в шприце'));assert.ok(dopamine.instruction.includes('Исх. 40 мг/мл · NaCl 0,9% до 5 мл'),dopamine.instruction);assert.ok(!dopamine.instruction.includes('мкг/кг'));
 assert.ok(dopamine.instruction.includes('инфузия 24 ч'));
 assert.deepEqual(dopamine.timing,[]);
});
test('Длительность непрерывной инфузии отличается от времени расходования полного шприца',()=>{
 const p=example();p.medicines=[{...newMedicine('midazolam','duration-syringe'),dose:'0.01',pump:'0.05',volume:'5',stock:'5',hours:'24'}];
 const r=calculate(p);assert.equal(r.valid,true);const row=buildWorkingRows(p,r).infusion.find(x=>x.medicineId);
 assert.equal(row.rate,'0,05');assert.equal(row.volume,'1,2');assert.equal(row.preparedVolume,'5');
 assert.ok(row.instruction.includes('инфузия 24 ч'));assert.ok(row.instruction.includes('шприц на 100 ч'));
 assert.ok(!row.instruction.includes('за 24 ч'));
 const draft=buildWorkingRows({...p,weight:''},calculate({...p,weight:''})).infusion.find(x=>x.medicineId);
 assert.ok(draft.instruction.includes('шприц на — ч'));assert.ok(!draft.instruction.includes('шприц на 100 ч'));
});
test('Частичные периодические введения не скрывают полный объём и точное время с переходом даты',()=>{
 const p=example();p.start='00:00';Object.assign(p.medicines[0],{dose:'10',interval:'24',first:'23:45',minutes:'30',volume:'2'});
 let r=calculate(p);assert.equal(r.valid,true);let row=buildWorkingRows(p,r).medication[0];
 assert.equal(row.partial,true);assert.equal(row.volume,'1');assert.equal(row.preparedVolume,'2');
 assert.ok(row.warning.includes('за сутки 1 мл'));assert.ok(row.warning.includes('полный объём введения 2 мл'));assert.ok(row.instruction.includes(row.warning));
 assert.deepEqual(row.timing,['23:45']);
 p.start='20:00';Object.assign(p.medicines[0],{first:'22:00',interval:'6'});
 r=calculate(p);assert.equal(r.valid,true);row=buildWorkingRows(p,r).medication[0];
 assert.deepEqual(row.timing,['22:00','04:00 +1','10:00 +1','16:00 +1']);
});
test('Нагрузка отдельно сохраняет полный раствор, поступившую часть и полный источник для приложения',()=>{
 const p={...example(),start:'00:00'},source='Вымышленный источник проверки нагрузки. '.repeat(100);
 Object.assign(p.medicines[0],{stock:'100',loading:true,loadingDose:'5',loadingVolume:'3',loadingFirst:'23:50',loadingMinutes:'30',loadingSource:source});
 const r=calculate(p);assert.equal(r.valid,true);const rows=buildWorkingRows(p,r).medication;
 const main=rows.find(row=>row.id==='example-amp'),load=rows.find(row=>row.kind==='loading');
 assert.equal(main.volume,'4');assert.equal(load.volume,'1');assert.equal(load.preparedVolume,'3');assert.equal(load.rate,'6');
 assert.deepEqual(load.timing,['23:50']);assert.equal(load.partial,true);
 assert.ok(load.instruction.startsWith('6,5 мг на нагрузку'));assert.ok(!load.instruction.includes('мг/кг'));assert.ok(load.instruction.includes('Конечный объём 3 мл'));assert.ok(!load.instruction.includes('0,065 мл'));
 assert.ok(load.warning.includes('за сутки 1 мл (≈2,2 мг)'));assert.ok(load.instruction.includes(load.warning));
 assert.deepEqual(load.notes,['Источник схемы: '+source.trim()]);assert.ok(!load.instruction.includes(source.trim()));
});
test('Короткая рабочая строка сохраняет малый положительный объём рядом с большой нагрузкой',()=>{
 const p=example();p.medicines=[{...newMedicine('ampsul','tiny-maintenance'),dose:'0.0000000000000000001',interval:'24',minutes:'60',volume:'0.000000000000000001',stock:'1',
  loading:true,loadingDose:'0.1',loadingVolume:'1',loadingMinutes:'30',loadingSource:'Вымышленная проверка точности'}];
 const r=calculate(p);assert.equal(r.valid,true);const rows=buildWorkingRows(p,r).medication;
 assert.equal(rows[0].volume,'< 0,1');assert.equal(rows[1].volume,'1');
 assert.ok(rows[0].instruction.includes('< 0,000001 мкг на введение'));
});
test('Неполные вычисления скрыты в рабочем виде, введённые параметры сохранены',()=>{
 const p=example();p.weight='';const sheet=buildWorkingRows(p,calculate(p));
 for(const row of [...sheet.infusion,...sheet.medication,...sheet.support]){
  assert.equal(row.volume,'—');assert.equal(row.rate,'—');assert.deepEqual(row.timing,[]);assert.equal(row.partial,false);
  assert.ok(!row.instruction.includes('NaN')&&!row.instruction.includes('Infinity'));
 }
 assert.ok(sheet.medication[0].instruction.startsWith('— мг на введение'));
 assert.equal(sheet.medication[0].preparedVolume,'2');
 assert.ok(sheet.infusion[0].instruction.includes('Ca глюконат 10% — мл (2 мл/кг)'));
});
test('Поддерживающие объёмы и смесь не превращаются в выдуманные времена введения',()=>{
 const p=example();Object.assign(p,{enteralMode:'feeds',formulaId:'nutrilon-pre-0',feedingMl:'3',feedingCount:'8',other:'1',flush:'2',gir:'5'});
 const r=calculate(p);assert.equal(r.valid,true);const rows=buildWorkingRows(p,r).support;
 assert.deepEqual(rows.map(row=>row.kind),['enteral','other','flush']);
 assert.deepEqual(rows.map(row=>row.volume),['24','1','2']);
 assert.ok(rows[0].instruction.includes('Нутрилон Пре 0; 3 мл × 8 кормлений'));
 assert.ok(rows[0].notes[0].includes(r.enteralNutrition.formula.source));
 assert.ok(rows.every(row=>row.timing.length===0&&row.rate==='—'));
});
test('Рабочее назначение аминокислот печатает остаток после смеси, а не общую цель белка',()=>{
 const p=example();Object.assign(p,{aa:'4',enteralMode:'feeds',formulaId:'nutrilon-pre-0',feedingMl:'5',feedingCount:'8',gir:'3',lowGlucose:'0'});
 const r=calculate(p);assert.equal(r.valid,true);const row=buildWorkingRows(p,r).infusion.find(row=>row.kind==='amino');
 assert.equal(row.volume,'42');assert.equal(row.rate,'≈1,8');
 assert.ok(row.instruction.includes('3,23 г/кг/сут → 4,2 г'),row.instruction);
 assert.ok(!row.instruction.includes('4 г/кг/сут'));
});
test('Покрытая смесью цель убирает ненужное введение аминокислот из рабочей сетки',()=>{
 for(const target of ['0.8','0.7']){
  const p=example();Object.assign(p,{aa:target,enteralMode:'feeds',formulaId:'nutrilon-pre-0',feedingMl:'5',feedingCount:'8',gir:'3',lowGlucose:'0',aaPercent:'',aaHours:''});
  const r=calculate(p);assert.equal(r.valid,true);assert.equal(r.aaMl,0);
  const rows=buildWorkingRows(p,r);assert.deepEqual(rows.infusion.map(row=>row.kind),['base','fat']);
  assert.equal(rows.support[0].volume,'40');assert.ok(rows.support[0].instruction.includes('5 мл × 8 кормлений'));
 }
});
test('Неизвестный состав смеси скрывает остаток аминокислот и не печатает цель как в/в дозу',()=>{
 const p=example();Object.assign(p,{aa:'4',enteralMode:'daily',enteralVolume:'40',formulaId:'none'});
 const r=calculate(p);assert.equal(r.valid,false);const row=buildWorkingRows(p,r).infusion.find(row=>row.kind==='amino');
 assert.equal(row.volume,'—');assert.equal(row.rate,'—');assert.ok(row.instruction.startsWith('— г/кг/сут → — г'));
 assert.ok(!row.instruction.includes('4 г/кг/сут'));
});

test('Печать: рецепт основной линии, доза и строка «что набрать» у препаратов',()=>{
 const p=example();p.medicines[0].stock='100';
 const r=calculate(p);const sheet=buildWorkingRows(p,r);const base=sheet.infusion[0];
 assert.deepEqual(base.recipe.map(([k])=>k),['Глюкоза 10%','Глюкоза 20%','Ca глюконат 10%','Гепарин']);
 assert.equal(base.recipe[0][1],'47,8 мл');assert.equal(base.recipe[3][1],'69 Ед');assert.ok(!base.detail.includes('гепарин'));
 assert.deepEqual(sheet.infusion[1].recipe,[['Аминокислоты 10%','46 мл']]);assert.deepEqual(sheet.infusion[2].recipe,[['Жировая эмульсия 20%','10 мл']]);
 const amp=sheet.medication[0];
 assert.equal(amp.dose,'≈48,8 мг');assert.equal(amp.brief,'37,5 мг/кг · Исх. 100 мг/мл · NaCl 0,9% до 2 мл · в/в (за 30 мин) · каждые 12 ч');assert.equal(amp.courseDay,1);
 assert.ok(!amp.brief.includes('08:00'));// время введения показывают стрелки в клетках часов
 const net=sheet.medication[1];assert.deepEqual(net.recipe,[['Доза','3,9 мг'],['Раствор','Исх. 25 мг/мл · NaCl 0,9% до 2 мл']]);
 // раствор 10 % отсутствует: нулевой компонент в рецепт не попадает
 const q={...example(),lowGlucose:'10',highGlucose:'20'};const rows=buildWorkingRows(q,calculate(q));
 assert.ok(rows.infusion[0].recipe.every(([,v])=>v!=='0 мл'));
});
test('Печать: непрерывная инфузия и нагрузка в одну строку',()=>{
 const p=example();p.medicines.push({...newMedicine('dopamine','dopamine'),dose:'5',pump:'0.5',volume:'24',stock:'40'});
 const r=calculate(p);assert.equal(r.valid,true);const row=buildWorkingRows(p,r).infusion.find(x=>x.medicineId==='dopamine');
 assert.ok(/ мг в шприце$/.test(row.dose),row.dose);assert.ok(row.brief.includes('до 24 мл'));assert.ok(row.brief.includes('шприц на'));
});

test('Курс: сутки от даты начала, при интервале 48 ч день пропуска без объёма и с датой следующего введения',()=>{
 const p=example();p.medicines[0].startDate='2026-10-05';// лист 06.10: вторые сутки
 const flu={...newMedicine('antifungal-flukonazol','flu'),dose:'6',interval:'48',first:'12:00',volume:'4',infusionHours:'1',route:'в/в (за 1 час)',startDate:'2026-10-05'};
 const gen={...newMedicine('antibiotic-gentamicin','gen'),dose:'4',interval:'48',first:'10:00',volume:'2',infusionHours:'0.5',route:'в/в (за 30 мин)',startDate:'2026-10-06'};
 p.medicines.push(flu,gen);
 const r=calculate(p);assert.equal(r.valid,true,r.errors.join('; '));
 const rows=buildWorkingRows(p,r).medication;
 assert.equal(rows[0].courseDay,2);assert.ok(!rows[0].brief.includes('сутки'));
 const f=rows.find(x=>x.medicineId==='flu'),g=rows.find(x=>x.medicineId==='gen');
 assert.equal(f.courseDay,2);assert.ok(f.brief.startsWith('сегодня пропуск · следующее введение 07.10 · '),f.brief);
 assert.equal(f.volume,'0');assert.deepEqual(f.timing,[]);
 assert.equal(g.courseDay,1);assert.ok(g.brief.startsWith('следующее 08.10 · '),g.brief);assert.deepEqual(g.timing,['10:00']);
 const fm=r.medicines.find(x=>x.id==='flu');assert.equal(fm.skipToday,true);assert.equal(fm.fluidVolume,0);assert.equal(fm.courseDay,2);
 // жидкость пропущенного препарата не входит в баланс
 const without=calculate({...p,medicines:p.medicines.filter(x=>x.id!=='flu')});assert.equal(r.drugMl,without.drugMl);
});

test('Без базы в обеих формах остаются отдельные инфузии и препараты',()=>{
 const p={...example(),weight:'1590',weightToday:'1605',fluid:'160',manualDrugMl:'10',lowSolution:'nacl',highGlucose:'10',
  enteralMode:'daily',enteralVolume:'167',formulaId:'nutrilon-pre-0',gir:'6',fat:'0',aa:'3',calciumMlPerKg:'0',withoutBase:true};
 const r=calculate(p);
 assert.ok(r.valid,r.errors.join(' · '));
 const {infusion,medication}=buildWorkingRows(p,r);
 assert.deepEqual(infusion.map(row=>row.kind),['amino']);
 assert.equal(infusion[0].volume,'5');assert.equal(infusion[0].rate,'≈0,2');
 assert.equal(medication.length,2);
 assert.ok(!buildNurseRows(p,r).some(row=>row.kind==='base'));
 const full={...p,withoutBase:false,enteralVolume:'254.4',manualDrugMl:'0',medicines:[]};
 const fullResult=calculate(full);
 assert.ok(fullResult.valid,fullResult.errors.join(' · '));
 assert.deepEqual(buildWorkingRows(full,fullResult).infusion,[]);
 assert.ok(!buildNurseRows(full,fullResult).some(row=>row.kind==='base'));
});
