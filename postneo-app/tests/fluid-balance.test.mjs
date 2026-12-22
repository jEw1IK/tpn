import test from 'node:test';
import assert from 'node:assert/strict';
import {calculate, example, fluidExcessMl, newMedicine, newEnteralRow} from '../lib/tpn.ts';
import {nextSheetInputs} from '../lib/sheet-flow.ts';
import {summarize} from '../lib/sheet-summary.ts';

const near=(x,y)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<1e-7,x+' != '+y);
// Синтетические контрольные объёмы для арифметики, не схема терапии.
const sample=(patch={})=>({...example(),weight:'1200',weightToday:'1200',fluid:'120',gir:'5',aa:'2',fat:'1.5',
 calciumMlPerKg:'0',lowGlucose:'5',highGlucose:'40',enteralMode:'feeds8',formulaId:'nutrilon-pre-0',
 feeds:Array(8).fill('3'),feedingRoute:'Зонд',...patch});
const extraMeds=()=>[
 {...newMedicine('ph-etamsylate','eth'),dose:'1',volume:'1',interval:'4',first:'08:00',route:'в/в'},
 {...newMedicine('ph-vitamin-k','k'),dose:'0.5',interval:'24',first:'10:00'}
];
function result(p,opts){
 const r=calculate(p,opts);
 assert.equal(r.valid,true,r.errors.join(', '));
 near(r.base,r.mixVolume+r.fluidPlan.additions);
 near(r.ivTotal,r.base+r.aaMl+r.fatLineMl+r.drugMl+r.flush+r.other);
 near(r.allFluid,r.ivTotal+r.enteralMl+r.enteralExtraFluid);
 near(r.allFluid,r.total+r.overshootMl-r.shortfallMl+(r.drugsOnTop?r.drugMl:0));
 if(!p.withoutBase)near(r.shortfallMl,0);
 near(r.lowMl+r.highMl,r.mixVolume);
 return r;
}
test('1200 г. Восемь кормлений, два антибиотика, шесть введений и витамин K по разным путям',()=>{
 const p=sample();const [eth,k]=extraMeds();const ab=p.medicines;
 for(const [medicines,drugMl,base] of [[[],0,87],[[ab[0]],4,83],[ab,8,79],[[...ab,eth],14,73],[[...ab,eth,k],14,73],[[...ab,eth,{...k,route:'в/в',volume:'2'}],16,71]]){
  const r=result({...p,medicines});near(r.aaMl,24);near(r.glucoseGrams,8.64);near(r.fatLineMl,9);
  near(r.enteralMl,24);near(r.enteralCountedMl,0);near(r.drugMl,drugMl);near(r.base,base);
  near(r.ivTotal,120);near(r.allFluid,144);near(fluidExcessMl(r),0);
  if(medicines.length>=3)assert.equal(r.medicines[2].times.length,6);
 }
 const a=result(sample({formulaId:'prenan-stage0'}));
 near(a.base,79);near(a.medicines[0].doseMg,45);near(a.medicines[1].doseMg,3.6);
});
test('Восемь кормлений и две смеси, добавочная вода, промывки, в/в объёмы вычтены ровно один раз',()=>{
 const p=sample({feeds:Array(8).fill('2'),extraFeeds:[{...newEnteralRow('second'),formulaId:'prenan-stage0',feeds:Array(8).fill('1')}],
  flush:'1.2',other:'1.3',enteralExtraFluid:'1.5',carrier:'Глюкоза 5%',carrierMl:'2',calciumMlPerKg:'1'});
 const r=result(p);
 near(r.base,75);near(r.mixVolume,71.8);near(r.ivTotal,118.5);near(r.allFluid,144);
});
test('Сценарий +20,73 мл. Не занижать потребность в глюкозе и не менять концентрации или дозы',()=>{
 const p=sample({weight:'1160',weightToday:'1160',fluid:'140',gir:'8.75',aa:'2.25',feeds:Array(8).fill('8'),carrier:'Вода для инъекций',carrierMl:'8.93',highGlucose:'10'});
 const before=structuredClone(p);const r=result(p);assert.deepEqual(p,before);
 near(r.total,162.4);near(r.ivTotal,119.13);near(r.allFluid,183.13);near(fluidExcessMl(r),20.73);
 near(r.fluidPlan.baseAvailable,81.4);near(r.fluidPlan.glucoseAvailable,72.47);near(r.fluidPlan.minGlucoseMl,93.2);
 near(r.fluidPlan.requiredPercent,932/72.47);near(r.glucoseGrams,9.32);near(r.base,102.13);
 near(summarize(p).total,183.13);near(summarize(p).perKg,183.13/1.16);
 const changed=result({...p,highGlucose:'20'});
 near(changed.allFluid,162.4);near(changed.base,81.4);near(fluidExcessMl(changed),0);
 near(changed.glucoseGrams,r.glucoseGrams);near(changed.aaGrams,r.aaGrams);near(changed.fatGrams,r.fatGrams);
});
test('Новый день требует ручного ввода, старый подписанный лист неизменен',()=>{
 const p=sample({drugFluid:'extra'});const old=result(p,{signed:true});
 near(old.base,87);near(old.allFluid,152);near(summarize(p,true).total,152);
 near(result(p).base,79);near(summarize(p).total,144);
 const next=nextSheetInputs({patient:{surname:'Тест',historyNumber:'0',birthDate:p.birthDate,admittedOn:p.birthDate,sex:'male',gestationWeeks:30,gestationDays:0,birthWeight:1200},date:'2026-10-07',weights:[],previous:p});
 assert.equal(next.drugFluid,'included');assert.equal(next.manualDrugMl,'');assert.equal(calculate(next).valid,false);near(result({...next,manualDrugMl:'8'}).base,79);assert.equal(p.drugFluid,'extra');
});
test('Если объём исчерпан без основы, программа не показывает отрицательные мл или мнимый запас',()=>{
 const r=result(sample({fluid:'40',lowGlucose:'0',gir:'0'}));
 near(r.fluidPlan.baseAvailable,-17);near(r.base,0);near(r.allFluid,65);near(fluidExcessMl(r),17);
 assert.equal(r.fluidPlan.requiredPercent,null);
});
test('Баланс и неизменность глюкозы при изменении объёма антибиотика и выбранных растворов',()=>{
 for(const high of [10,20,40])for(const amount of ['0.25','1','2','3.7','5'])for(const feed of ['0','1','2','3']){
  const p=sample({feeds:Array(8).fill(feed),highGlucose:String(high)});
  p.medicines[0].volume=amount;const r=result(p);
  const available=144-Number(feed)*8-24-9-4-Number(amount)*2;
  near(r.fluidPlan.baseAvailable,available);near(r.glucoseGrams,8.64);
  near(r.base,Math.max(available,864/high));near(fluidExcessMl(r),Math.max(0,864/high-available));
 }
});

test('Врач вводит объём один раз, подсказка меняется независимо от баланса',()=>{
 const p=sample({manualDrugMl:'12,5',flush:'1',other:'2'});
 const r=result(p);
 near(r.estimatedDrugMl,8);near(r.drugMl,12.5);near(r.base,71.5);near(r.allFluid,144);
 const pump={...newMedicine('dopamine','dop'),dose:'5',pump:'0.5',hours:'24'};
 const changed=result({...p,medicines:[...p.medicines,pump]});
 near(changed.estimatedDrugMl,20);near(changed.base,71.5);near(changed.drugDifference,-7.5);
 const slower=result({...p,medicines:[...p.medicines,{...pump,pump:'0.25'}]});
 near(slower.estimatedDrugMl,14);near(slower.base,71.5);
 near(result(p,{signed:true}).base,71.5);
});
test('Пустой ввод с назначениями не равен нулю. Ноль и пустой лист допустимы',()=>{
 for(const manualDrugMl of ['','-1','abc','1,2.3']){
  const r=calculate(sample({manualDrugMl}));
  assert.equal(r.valid,false);assert.equal(r.allFluid,null);near(r.estimatedDrugMl,8);
 }
 near(result(sample({manualDrugMl:'0'})).base,87);
 near(result(sample({manualDrugMl:'',medicines:[]})).base,87);
 near(result(sample({manualDrugMl:'4',medicines:[]})).base,83);
});
test('Для неполных назначений подсказка недоступна, инсулин не дублируется',()=>{
 const p=sample({manualDrugMl:'20',insulin:'0.1'});
 const r=result(p);near(r.estimatedDrugMl,20);near(r.base,67);
 p.medicines[0].dose='';const bad=calculate(p);
 assert.equal(bad.estimatedDrugMl,null);assert.equal(bad.valid,false);
});

const noBaseSample=()=>sample({
 weight:'1590',weightToday:'1605',fluid:'160',enteralMode:'daily',enteralVolume:'167',aa:'3',fat:'0',gir:'6',
 lowSolution:'nacl',manualDrugMl:'10',medicines:[
  {...newMedicine('analeptic-kofein-benzoat-na-20','caffeine'),route:'в/в',volume:'2',interval:'24',dose:'5',first:'13:00'},
  ...example().medicines,
 ],
});
function checkNoBase(r){
 assert.equal(r.noBase,true);
 for(const key of ['base','baseRate','glucoseGrams','actualGir','mixVolume','lowMl','highMl','heparinUnits'])assert.equal(r[key],0,key);
 near(r.sodium.lineMmol,0);
}
test('Без базы сохраняет Аминовен и лекарства, показывает 182 из 254,4 мл и остаток 72,4 мл',()=>{
 const p=noBaseSample();
 assert.equal(p.withoutBase,false);
 const ordinary=result(p);
 assert.equal(ordinary.noBase,false);
 near(ordinary.total,254.4);near(ordinary.base,72.4);near(ordinary.heparinUnits,39);near(ordinary.sodium.lineMmol,72.4*0.154);
 p.withoutBase=true;
 const before=structuredClone(p);
 for(const signed of [false,true]){
  const r=result(p,{signed});checkNoBase(r);
  near(r.total,254.4);near(r.enteralMl,167);near(r.aaMl,5);near(r.aaRate,5/24);near(r.drugMl,10);near(r.estimatedDrugMl,10);
  near(r.ivTotal,15);near(r.allFluid,182);near(r.receivedPerKg,182/1.605);near(r.shortfallMl,72.4);near(r.overshootMl,0);
  near(r.sodium.totalMmol,ordinary.sodium.diluentMmol);assert.ok(r.sodium.totalMmol>0);
  assert.deepEqual(r.medicines,ordinary.medicines);near(summarize(p,signed).total,182);
 }
 assert.deepEqual(p,before);assert.deepEqual(result({...p,withoutBase:false}),ordinary);
});
test('Полный энтеральный объём автоматически убирает базу и гепарин, превышение учитывается отдельно',()=>{
 const p=sample({weight:'1000',fluid:'100',enteralMode:'daily',enteralVolume:'100',aa:'0',fat:'0',medicines:[]});
 const full=result(p);checkNoBase(full);near(full.ivTotal,0);near(full.allFluid,100);near(full.overshootMl,0);
 const extra=result({...p,enteralVolume:'95',enteralExtraFluid:'5'});checkNoBase(extra);near(extra.allFluid,100);
 const withAmino={...p,aa:'3.1'};
 for(const patch of [{withoutBase:true},{withoutBase:false,heparin:'0'}]){
  const r=result({...withAmino,...patch},{signed:true});checkNoBase(r);
  near(r.aaMl,5);near(r.allFluid,105);near(r.overshootMl,5);near(r.shortfallMl,0);
 }
 delete withAmino.withoutBase;
 const legacy=result(withAmino,{signed:true});
 near(legacy.heparinUnits,3);assert.equal(legacy.noBase,false);
 for(const withoutBase of [undefined,false]){
  const auto=result({...withAmino,withoutBase});
  near(auto.base,0);near(auto.heparinUnits,3);near(auto.allFluid,105);
 }
});
test('Без базы не отменяет в/в глюкозу, электролиты, добавки или проводник, конфликт делает лист невалидным',()=>{
 for(const patch of [{gir:'8'},{calciumMlPerKg:'1'},{kcl:'0.01'},{nacl09:'0.01'},{soluvit:'0.1'},{carrier:'NaCl 0,9%',carrierMl:'2'}]){
  const p={...noBaseSample(),...patch,withoutBase:true},before=structuredClone(p);
  const r=calculate(p),standard=result({...p,withoutBase:false});
  assert.equal(r.valid,false);assert.equal(r.noBase,false);assert.ok(r.issues.some(i=>i.field==='withoutBase'));
  near(r.base,standard.base);near(r.glucoseGrams,standard.glucoseGrams);near(r.fluidPlan.additions,standard.fluidPlan.additions);
  assert.deepEqual(p,before);
 }
});
test('Без основной линии её настройки не нужны. Неизвестный объём препаратов не считается нулём',()=>{
 const p={...noBaseSample(),withoutBase:true,baseHours:'',lowSolution:'glucose',lowGlucose:'',highGlucose:'',heparin:''};
 checkNoBase(result(p));
 const incomplete=calculate({...p,manualDrugMl:''});
 assert.equal(incomplete.valid,false);assert.equal(incomplete.allFluid,null);assert.ok(incomplete.issues.some(i=>i.field==='manualDrugMl'));
});
test('Полное энтеральное питание не отменяет назначенные компоненты основной линии',()=>{
 const p=sample({weight:'1000',fluid:'100',enteralMode:'daily',enteralVolume:'100',aa:'0',fat:'0',medicines:[]});
 for(const patch of [{gir:'7'},{nacl10:'1'}]){
  const r=result({...p,...patch});
  assert.equal(r.noBase,false);assert.ok(r.base>0);near(r.overshootMl,r.base);near(r.shortfallMl,0);
  const conflict=calculate({...p,...patch,withoutBase:true});
  assert.equal(conflict.valid,false);assert.ok(conflict.issues.some(i=>i.field==='withoutBase'));
 }
});
