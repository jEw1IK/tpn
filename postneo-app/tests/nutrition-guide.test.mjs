import test from 'node:test';
import assert from 'node:assert/strict';
import {energyContext} from '../lib/energy-guide.ts';
import {calculateEnteral,example,newEnteralRow} from '../lib/tpn.ts';
const sample=()=>({...example(),weight:'1347',weightToday:'1490',enteralMode:'feeds8',formulaId:'grudnoe-moloko',feeds:Array(8).fill('13'),extraFeeds:[{...newEnteralRow('b'),formulaId:'nutrilon-pre-0',feeds:Array(8).fill('8')}]});
const near=(x,y)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<1e-8);
test('ЭП • грудное молоко и смесь, масса для счёта',()=>{
 const r=calculateEnteral(sample());assert.ok(r.valid);near(r.volumeMl,168);
 for(const [k,v] of Object.entries({proteinG:2.756,fatG:6.488,carbohydrateG:12.8,energyKcal:121.28})){
  near(r.daily[k],v);near(r.perKg[k],v/1.347);
 }
});
test('ЭП • изменение порции, третья смесь, вода',()=>{
 const p=sample();p.feeds[0]='6,5';p.extraFeeds.push({...newEnteralRow('c'),formulaId:p.formulaId,feeds:['6.5']});p.enteralExtraFluid='25';
 const r=calculateEnteral(p);near(r.daily.proteinG,2.756);near(r.volumeMl,168);
});
test('ЭП • трофическое питание отображается без вычета из ПП',()=>{
 const r=calculateEnteral({...sample(),feeds:Array(8).fill('2'),extraFeeds:[],trophicRule:'kr'});
 assert.ok(!r.counted);near(r.daily.proteinG,0.168);near(r.countedDaily.proteinG,0);
});
test('ЭП • неизвестный состав не считать нулём, при пустой массе скрыть значения на кг',()=>{
 const p=sample();assert.equal(calculateEnteral({...p,weight:''}).perKg,null);
 p.extraFeeds[0].formulaId='none';assert.equal(calculateEnteral(p).daily,null);
});
test('Методичка • 36+6 и 37+0, сутки 4 и 5, масса при рождении',()=>{
 const p={gestation:'36',gestationDays:'6',birthWeight:'1799',day:'4'};
 const a=energyContext(p);assert.ok(a.pre&&a.early&&a.espghanGroup);
 assert.equal(energyContext({...p,birthWeight:'1800'}).espghanGroup,false);
 const t=energyContext({...p,gestation:'37',gestationDays:'0',day:'5'});
 assert.ok(!t.pre&&!t.early&&!t.espghanGroup);
 assert.equal(energyContext({...p,gestationDays:'7'}).pre,null);
 assert.equal(energyContext({...p,day:''}).early,null);
});
