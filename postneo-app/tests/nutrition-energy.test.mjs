import assert from 'node:assert/strict';
import test from 'node:test';
import {calculate,enteralFormulas,example,newEnteralRow} from '../lib/tpn.ts';
import {energyDraft,energyVersion} from '../lib/nutrition-energy.ts';
import {summarize} from '../lib/sheet-summary.ts';
import {nextSheetInputs} from '../lib/sheet-flow.ts';

const near=(x,v)=>assert.ok(Number.isFinite(x)&&Math.abs(x-v)<1e-8,JSON.stringify({x,v}));
const sample=(id='prenan-stage0')=>({...example(),sheetDate:'2026-03-31',birthDate:'2026-03-01',day:'31',gestation:'29',weight:'1347',birthWeight:'1090',weightToday:'1347',fluid:'160',aa:'3',gir:'8.5',fat:'0',calciumMlPerKg:'0',enteralMode:'feeds8',formulaId:'grudnoe-moloko',feeds:Array(8).fill('13'),feedingRoute:'Зонд',extraFeeds:[{...newEnteralRow('second'),formulaId:id,feeds:Array(8).fill('8'),route:'Зонд'}],manualDrugMl:'2',medicines:[],lowGlucose:'5',highGlucose:'20'});
// Public MyTPN UI observations, 19 Dec 2026, synthetic input. Per 100 mL P/F/C/kcal.
// Last four columns: displayed IV glucose grams, IV amino grams, total kcal, kcal/kg for 104+64 mL.
export const observed=[
 ['prenan-stage0',2.88,3.99,8.12,80,3.79,1.1,137.1,101.8],
 ['prenan',2.30,4.20,7.50,80,4.19,1.4,138.7,103],
 ['nan1-optipro',1.24,3.60,7.50,67,4.19,2.1,130.4,96.8],
 ['grudnoe-moloko',1.05,3.9,7.2,68,4.39,2.2,131.8,97.8],
 ['grudnoe-moloko-n',1.40,3.89,6.6,67,4.79,2,132.8,98.6],
 ['alfare',2,3.40,7.3,68,4.29,1.6,131.4,97.6],
 ['alfare-allergy',1.7,3.4,7.3,67,4.29,1.8,130.8,97.1],
 ['alfare-amino',1.9,3.4,7.9,70,3.89,1.7,131.1,97.3],
 ['moloko-20ml-prenan-fm85',2.6,3.5,10.6,84.5,2.19,1.2,133.6,99.2],
 ['moloko-25ml-prenan-fm85',2.6,3.5,10.6,84.5,2.19,1.2,133.6,99.2],
];
for(const [id,proteinG,fatG,carbohydrateG,energyKcal,glucose,aa,myKcal] of observed){
 test('Энергия • 104 мл молока + 64 мл '+id,()=>{
  const formula=enteralFormulas.find(f=>f.id===id);
  assert.deepEqual(formula.per100ml,{proteinG,fatG,carbohydrateG,energyKcal});
  const r=calculate(sample(id));
  assert.ok(r.valid,r.errors.join(', '));
  const iv=id==='alfare-amino'?3.99:glucose; // 12.544 g feed CHO -> 12.5 in PostNeo. Do not silently alter prescribed glucose.
  near(r.glucoseGrams,iv);near(r.aaGrams,aa);near(r.energy.aminoKcal,aa*4);
  const en=68*1.04+energyKcal*.64;
  near(r.energy.enteralKcal,en);near(r.energy.parenteralKcal,4*(iv+aa));
  near(r.energy.totalKcal,en+4*(iv+aa));near(r.energy.perKg,r.energy.totalKcal/1.347);
  near(r.kr.totalKcal,r.energy.totalKcal-4*aa);near(r.allFluid,215.52);
  assert.ok(Math.abs((en+glucose*4)-myKcal)<0.06);
 });
}
test('Энергия • контроль АК 11, 5 и 0 мл, в/в глюкоза неизменна',()=>{
 for(const [aa,ml,total] of [['3',11,141.48],['2.5',5,139.08],['2.1',0,137.08]]){
  const r=calculate({...sample(),aa});near(r.aaMl,ml);near(r.energy.totalKcal,total);near(r.kr.totalKcal,137.08);
 }
});
test('Энергия • исходная смесь, сохранение дозы и превышения по жидкости',()=>{
 const r=calculate({...sample('nutrilon-pre-0'),highGlucose:'10'});
 near(r.energy.totalKcal,140.84);near(r.aaMl,12);near(r.glucoseGrams,3.69);near(r.allFluid,218.9);near(r.overshootMl,3.38);
});
test('Энергия • подпись старого листа, новая подпись и карточка',()=>{
 const before=sample(),saved=energyDraft(before,'СМОФлипид 20%');
 assert.ok(calculate(before,{signed:true}).energy.legacy);
 near(summarize(before,true).kcal,137.08/1.347);
 near(summarize(saved,true).kcal,141.48/1.347);near(summarize(before,false).kcal,141.48/1.347);
 const copy=nextSheetInputs({patient:{...before,gestationWeeks:29,gestationDays:0,admittedOn:before.birthDate},date:'2026-04-01',previous:before,weights:[]});
 assert.equal(copy.energyVersion,energyVersion);assert.equal(before.energyVersion,undefined);
});
test('Энергия • эмульсия по марке и концентрации, без объёма Виталипида',()=>{
 for(const [name,percent,factor] of [['Липоплюс 20%','20',1.91],['СМОФлипид 20%','20',2],['Интралипид 20%','20',2],['Интралипид 10%','10',1.1]]){
  const p=energyDraft({...sample(),feeds:[],extraFeeds:[],fat:'1.5',fatPercent:percent,vitalipid:'4',lowSolution:'water',highGlucose:'40'},name);
  const r=calculate(p,{signed:true});assert.ok(r.valid);near(r.energy.fatKcal,r.fatMl*factor);near(r.energy.fatKcal,(r.fatLineMl-r.vitalipidMl)*factor);
  assert.equal(calculate({...p,lipidProduct:'unknown'}).energy.totalKcal,null);
  assert.equal(calculate({...p,fatPercent:'15'}).energy.totalKcal,null);
 }
});
test('Энергия • трофическое ЭП включено один раз, цель белка и вычет неизменны',()=>{
 const r=calculate({...sample(),feeds:Array(8).fill('2'),extraFeeds:[],lowSolution:'water',highGlucose:'40'});
 assert.ok(!r.enteralNutrition.counted);near(r.energy.enteralKcal,10.88);near(r.kr.enteralKcal,0);near(r.aaGrams,4);
 near(r.energy.totalKcal,r.energy.parenteralKcal+10.88);
});
test('Энергия • проводник, дипептид, масса для счёта, неизвестный состав',()=>{
 const p={...sample(),weightToday:'1600',carrier:'Глюкоза 5%',carrierMl:'5',dipeptiven:'1',highGlucose:'40'};
 const r=calculate(p);near(r.energy.carrierKcal,1);near(r.energy.dipeptideKcal,1.347*.8);near(r.energy.perKg,(141.48+1+1.347*.8)/1.347);
 near(calculate({...p,carrier:'NaCl 0,9%'}).energy.carrierKcal,0);
 assert.equal(calculate({...p,formulaId:'none'}).energy.totalKcal,null);
 assert.equal(calculate({...p,weight:''}).energy.perKg,null);
});
