import {calculate, example,newEnteralRow,newMedicine} from '../lib/tpn.ts'
const med=(id,dose,interval,volume,start,first='08:00')=>({...newMedicine(id,id),dose,interval,volume,startDate:'2026-03-'+start,first});
const meds=[med("other-vit-d","500","24","","09"),med("ph-epoetin","200","48","","12"),med("antifungal-flukonazol","3","72","2.1","21"),med('analeptic-kofein-benzoat-na-20','5','24','2','29'),med("ph-simethicone","14","8","","28")];
export const sample=(weight,extra={})=>({...example(),sheetDate:'2026-03-31',birthDate:'2026-03-01',day:'31',gestation:'29',weight,birthWeight:'1090',weightToday:weight,fluid:'160',aa:'3',gir:'8.5',fat:'0',calciumMlPerKg:'0',enteralMode:'feeds8',formulaId:'grudnoe-moloko',feeds:Array(8).fill('13'),feedingRoute:'Зонд микроструйно',extraFeeds:[{...newEnteralRow('second'),formulaId:'nutrilon-pre-0',feeds:Array(8).fill('8'),route:'Зонд микроструйно'}],manualDrugMl:'2',medicines:meds,lowGlucose:'5',highGlucose:'10',...extra})
import test from 'node:test';
import assert from 'node:assert/strict';
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-6,`${a} != ${b}`);
// Synthetic software fixtures only. No patient identifiers or clinical recommendations.
for(const [weight,plan,aa,line,day,delta,controlLine] of [
 ['1347',215.52,12,36.9,218.9,3.38,34.52],
 ['1390',222.4,14,42.1,226.1,3.7,39.4],
]){
 test(weight+' г • ГМ и Нутрилон Пре 0 • 5/10%',()=>{
  const p=sample(weight),r=calculate(p);
  assert.equal(r.valid,true,r.errors.join(', '));
  near(r.total,plan);near(r.enteralMl,168);near(r.aaMl,aa);near(r.estimatedDrugMl,2);near(r.drugMl,2);
  near(r.base,line);near(r.allFluid,day);near(r.overshootMl,delta);
  near(r.allFluid,r.enteralMl+r.ivTotal);near(r.ivTotal,r.aaMl+r.base+2);
  const zero=calculate({...p,manualDrugMl:'0'});
  near(zero.allFluid,day-2);near(zero.base,line);near(zero.estimatedDrugMl,2);
 });
 test(weight+' г • PreNAN Stage0 • контрольный расчёт 5/20%',()=>{
  const p=sample(weight,{highGlucose:'20'});
  p.extraFeeds[0].formulaId='prenan-stage0';
  const r=calculate(p),zero=calculate({...p,manualDrugMl:'0'});
  assert.equal(r.valid,true,r.errors.join(', '));assert.equal(zero.valid,true);
  near(r.base,controlLine);near(r.aaMl,aa-1);near(r.enteralMl,168);
  near(r.allFluid,plan);near(zero.allFluid,plan);near(zero.base,r.base+2);
 });
}
