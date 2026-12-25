import test from 'node:test';
import assert from 'node:assert/strict';
import {calculate,calculateEnteral,example,changeEnteralMode,canFortify,fm85ProteinMg,fm85Fits} from '../lib/tpn.ts';
import {summarize} from '../lib/sheet-summary.ts';
import {nextSheetInputs} from '../lib/sheet-flow.ts';

const near=(x,y)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<1e-10,String(x)+' vs '+y);
const model=(overrides={})=>({...example(),weight:'1500',fluid:'160',enteralMode:'feeds8',formulaId:'grudnoe-moloko',
 feeds:Array(8).fill('25'),medicines:[],manualDrugMl:'',aa:'3',lowGlucose:'0',highGlucose:'40',calciumMlPerKg:'0',heparin:'0',...overrides});
const once=(dose,i=0)=>Array.from({length:8},(_,j)=>j===i?dose:0);
const alternating=[.5,0,.5,0,.5,0,.5,0];

test('Фракции пакетика привязаны к часам. Белок, жир, углеводы и энергия считаются без округления порции',()=>{
 for(const [dose,grams,mg] of [[.25,.08875,89],[.5,.1775,178],[1,.355,355]]){
  assert.equal(fm85ProteinMg(dose),mg);
  for(let i=0;i<8;i++){
   const input=model({fm85:once(dose,i)}),copy=structuredClone(input);
   const en=calculateEnteral(input);
   assert.equal(en.valid,true);assert.deepEqual(input,copy);
   assert.equal(en.primaryFm85.portions[i],dose);
   near(en.fm85.daily.proteinG,grams);near(en.daily.proteinG,2.1+grams);
   near(en.daily.fatG,7.8+.181*dose);near(en.daily.carbohydrateG,14.4+.324*dose);
   near(en.daily.energyKcal,136+4.35*dose);near(en.perKg.proteinG,(2.1+grams)/1.5);
   near(en.volumeMl,200);
  }
 }
});

test('Четыре четверти дают ровно один пакетик, без округления каждой до 89 мг',()=>{
 const a=calculateEnteral(model({fm85:[.25,0,.25,0,.25,0,.25,0]})),b=calculateEnteral(model({fm85:once(1)}));
 assert.deepEqual(a.daily,b.daily);assert.equal(fm85ProteinMg(a.fm85.sachets),355);
});

test('Чередование кормлений уменьшает в/в аминокислоты и сохраняет объём молока',()=>{
 const a=calculate(model()),p=model({fm85:alternating,weightToday:'1650'}),b=calculate(p);
 assert.ok(a.valid&&b.valid,b.errors.join(', '));
 near(a.aaMl,24);near(b.aaMl,17);near(b.aaGrams,1.7);
 near(b.enteralNutrition.daily.proteinG,2.81);near(b.enteralNutrition.perKg.proteinG,2.81/1.5);
 near(b.enteralNutrition.fm85.daily.proteinG,.71);
 near(b.enteralSubtracted.proteinG,2.8);near(b.proteinPlan.achievedPerKg,(2.81+1.7)/1.5);
 near(summarize(p).protein,b.proteinPlan.achievedPerKg);near(b.energy.enteralKcal,144.7);
 near(a.allFluid,b.allFluid);near(b.enteralMl,200);near(b.allFluid,240);
});

test('Две строки молока с независимыми порциями и смесь суммируются один раз',()=>{
 const p=model({feeds:['25','','25','','','','',''],fm85:once(.5),
  extraFeeds:[{id:'m',formulaId:'grudnoe-moloko-n',feeds:['','25','','25','','','',''],route:'',fm85:once(1,3)},
  {id:'mix',formulaId:'nutrilon-pre-0',feeds:['','','','','10','10','10','10'],route:''}]});
 const en=calculateEnteral(p);
 assert.ok(en.valid);near(en.volumeMl,140);near(en.fm85.sachets,1.5);
 near(en.rows[0].fm85.daily.proteinG,.355);assert.equal(en.rows[1].fm85,null);
 near(en.daily.proteinG,.525+.7+1.04+1.5*.355);
 near(calculateEnteral({...p,extraFeeds:[]}).daily.proteinG,.525+.1775);
});

test('Обогащать можно только чистое молоко. В старых готовых составах дополнительный FM 85 не учитывается',()=>{
 for(const id of ['grudnoe-moloko','grudnoe-moloko-n'])assert.equal(canFortify(id),true);
 for(const id of ['none','nutrilon-pre-0','moloko-20ml-prenan-fm85','moloko-25ml-prenan-fm85']){
  assert.equal(canFortify(id),false);
  const a=calculate(model({formulaId:id,fm85:once(.25)}));
  assert.equal(a.valid,false);assert.equal(a.enteralNutrition.daily,null);assert.equal(a.aaMl,null);
  assert.ok(a.issues.some(x=>x.field==='fm85'));
 }
 const p=model({formulaId:'moloko-25ml-prenan-fm85'});
 near(calculateEnteral(p).daily.proteinG,5.2);
 assert.deepEqual(calculate(p),calculate({...p,fm85:once(0)}));
});

test('Ограничение концентрации и пустого кормления проверяется отдельно в каждом часу',()=>{
 for(const [volume,dose] of [['6,25',.25],['12,5',.5],['25',1]]){
  assert.ok(fm85Fits(volume,dose));
  for(const lowered of ['', '0', 'x',String(Number(volume.replace(',','.'))-.01)]){
   assert.equal(fm85Fits(lowered,dose),false);
   const p=model({fm85:once(dose,5)});p.feeds[5]=lowered;
   const r=calculate(p);assert.ok(!r.valid);assert.ok(r.issues.some(x=>x.field==='fm85'&&x.message.includes('00:00')));
   assert.equal(r.aaGrams,null);assert.equal(r.enteralNutrition.daily,null);
  }
 }
 const extra={id:'row',formulaId:'grudnoe-moloko',feeds:Array(8).fill('10'),fm85:once(1),route:''};
 const en=calculateEnteral(model({extraFeeds:[extra]}));
 assert.equal(en.valid,false);assert.ok(en.issues.some(x=>x.field==='extraFeeds:row:fm85'));
 assert.equal(en.daily,null);assert.equal(en.volumeMl,280);
});

test('Некорректное расписание не даёт ложного белкового плана и не оживает при смене режима',()=>{
 for(const doses of [null,[],[1],Array(9).fill(1),once(.75),once(-1),once('0.5'),once(null),once(NaN),{},new Array(8)]){
  const r=calculate(model({fm85:doses}));assert.ok(!r.valid);assert.equal(r.aaMl,null);assert.equal(r.enteralNutrition.daily,null);
 }
 assert.equal(changeEnteralMode(model({fm85:alternating}),'daily').patch,null);
 assert.equal(calculateEnteral(model({enteralMode:'daily',enteralVolume:'200',fm85:alternating})).valid,false);
});

test('Трофическое питание сохраняет весь фактический белок, а правило вычитания из ПП не меняется',()=>{
 const p=model({feeds:['25','','','','','','',''],fm85:once(.25)});
 const a=calculate(p),b=calculate({...p,trophicRule:'always'});
 near(a.enteralNutrition.daily.proteinG,.35125);
 near(a.proteinPlan.enteralGrams,0);near(a.aaGrams,4.5);near(a.proteinPlan.achievedGrams,4.85125);
 near(b.proteinPlan.enteralGrams,.4);near(b.aaGrams,4.1);near(b.proteinPlan.achievedGrams,4.45125);
});

test('Сохранение и перенос листа сохраняют доли, новый пустой лист без добавки',()=>{
 const previous=JSON.parse(JSON.stringify(model({fm85:alternating})));
 const patient={surname:'Тест',historyNumber:'TEST',birthDate:'2026-10-04',sex:'male',gestationWeeks:31,gestationDays:0,birthWeight:1500,admittedOn:'2026-10-04'};
 const input={patient,date:'2026-10-07',weights:[{date:'2026-10-07',grams:1500}]};
 const p=nextSheetInputs({...input,previous});
 assert.deepEqual(p.fm85,alternating);near(calculateEnteral(p).fm85.daily.proteinG,.71);
 assert.equal(calculateEnteral(nextSheetInputs({...input,previous:null})).fm85,null);
});
