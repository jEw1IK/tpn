import {preparationDisplay} from '../lib/medicine-display.ts';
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
 assert.equal(row.dose,'6,735 мг');
 assert.match(row.brief,/Конечный объём 2 мл/);
 assert.doesNotMatch(row.brief,/проверь|сверить|набирать|предупреждение|0,1 мл/i);
 assert.match(row.brief,/NaCl 0,9%/);
 assert.doesNotMatch(row.brief,/0,03(?:3675)?\s*мл/);
 assert.doesNotMatch(detail.details.join(' '),/0,03\s*мл/);
 assert.match(detail.details.join(' '),/6,735\s*мг/);
 assert.equal(row.volume,'2');
});

test('Печать • цитрат 20 мг/мл остаётся отдельно от бензоата при той же введённой дозе',()=>{
 const {med,row}=sheet('ph-caffeine-citrate',{route:'в/в (за 30 мин)'});
 near(med.doseMg,6.735);near(med.stockMl,0.33675);
 assert.match(row.label,/цитрат.*20\s*мг\/мл/i);
 assert.equal(row.dose,'6,735 мг');
 assert.match(row.brief,/0,33675\s*мл/);
 assert.doesNotMatch(row.brief,small);
 assert.equal(row.rate,'4');assert.equal(row.volume,'2');
});

test('Печать • разовая доза и суточный объём неразведённого препарата используют массу сегодня',()=>{
 const {med,row}=sheet('antifungal-flukonazol',{dose:'3',volume:''},'1390');
 near(med.doseMg,4.17);near(med.stockMl,2.085);near(med.fluidVolume,2.085);
 assert.equal(row.dose,'4,17 мг');assert.equal(row.volume,'2,085');
 assert.match(row.brief,/2,085\s*мл/);assert.match(row.brief,/без разведения/i);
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
 assert.equal(load.dose,'6,735 мг');assert.match(load.brief,/Конечный объём 1 мл/);assert.doesNotMatch(load.brief,/0,06735|сверить|предупреждение/i);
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
 assert.equal(changed.row.dose,'9,99 мг');
 assert.match(changed.row.brief,/0,999 мл из 10 мг\/мл/);
});
test('Печать • длительность шприца и инфузии раздельны, предупреждение о шаге помпы сохраняется',()=>{
 const {row}=sheet('dopamine',{volume:'12',pump:'0.25',hours:'12'});
 assert.match(row.brief,/инфузия 12 ч · шприц на 48 ч/);
});
test('Расчёт • карточка хранит точный объём без записи в печатную инструкцию',()=>{
 const m={...newMedicine('analeptic-kofein-benzoat-na-20','med'),route:'в/в',volume:'2',interval:'24',dose:'5'};
 const r=calculate({...example(),weight:'1347',medicines:[m]});
 const info=preparationDisplay(m,r.medicines[0]);
 assert.equal(info.math,'Расчёт при 200 мг/мл · 0,033675 мл');
 assert.equal(info.small,true);
});
