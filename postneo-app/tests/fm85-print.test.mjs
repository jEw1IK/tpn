import test from 'node:test';
import assert from 'node:assert/strict';
import {calculate,example} from '../lib/tpn.ts';
import {buildNurseHours,buildNurseRows} from '../lib/nurse-sheet.ts';
import {buildWorkingRows} from '../lib/nurse-working-sheet.ts';

const milk=()=>({...example(),weight:'2500',weightToday:'2500',fluid:'160',lowGlucose:'0',highGlucose:'40',
 enteralMode:'feeds8',formulaId:'grudnoe-moloko',feeds:Array(8).fill('25'),medicines:[]});
function sheets(p,valid=true){
 const r=calculate(p);
 assert.equal(r.valid,valid,r.errors.join(' · '));
 const full=buildNurseRows(p,r).filter(row=>row.kind==='enteral');
 const work=buildWorkingRows(p,r).support.filter(row=>row.kind==='enteral');
 assert.deepEqual(work.map(x=>x.fm85),full.map(x=>x.fm85));
 return {r,full,work};
}

test('FM 85 на печати привязан к часам молока, включая полночь и смену начала суток',()=>{
 const fm85=[.25,0,.5,0,0,1,0,.25];
 for(const start of ['08:00','18:00']){
  const p={...milk(),fm85,start};
  const {full,work}=sheets(p);
  const hours=buildNurseHours(start);
  const marks=work[0].fm85.marks;
  assert.equal(marks.length,24);
  assert.equal(marks.filter(Boolean).length,4);
  for(const [time,label] of [['09:00','¼'],['12:00',''],['15:00','½'],['00:00','1'],['06:00','¼']]){
   const i=hours.findIndex(h=>h.time===time);
   assert.equal(work[0].marks[i],'25');
   assert.equal(marks[i],label);
  }
  assert.equal(work[0].volume,'200');
  assert.match(work[0].instruction,/FM 85.*пакетика.*09:00 — ¼.*15:00 — ½.*00:00 — 1.*06:00 — ¼/);
  assert.ok(full[0].details.includes(work[0].fm85.instruction));
 }
});

test('Каждый ряд молока имеет свою схему FM 85, у смеси остаются только миллилитры',()=>{
 const p={...milk(),feeds:['25','','25','','25','','25',''],fm85:[.5,0,0,0,1,0,0,0],
  extraFeeds:[
   {id:'mix',formulaId:'nutrilon-pre-0',feeds:['','25','','','','25','',''],route:''},
   {id:'other',formulaId:'grudnoe-moloko-n',feeds:['','','','25','','','','25'],route:'Соска',fm85:[0,0,0,.25,0,0,0,.5]},
  ]};
 const {r,work}=sheets(p);
 assert.equal(r.enteralMl,200);
 assert.deepEqual(work.map(x=>x.volume),['100','50','50']);
 assert.deepEqual(work.map(x=>x.fm85?.marks.filter(Boolean)),[['½','1'],undefined,['¼','½']]);
 assert.match(work[2].instruction,/18:00 — ¼.*06:00 — ½/);
 assert.doesNotMatch(work[1].instruction,/FM 85/);
});

test('Прежние листы, готовые составы и нулевые порции не получают строку добавки',()=>{
 for(const formulaId of ['grudnoe-moloko','moloko-25ml-prenan-fm85']){
  const p={...milk(),formulaId};
  const {full,work}=sheets(p);
  assert.equal(full[0].fm85,undefined);
  assert.equal(work[0].fm85,undefined);
  assert.deepEqual(sheets({...p,fm85:Array(8).fill(0)}).work,work);
 }
});

test('Ошибки обогащения в любой строке исключают печать неподтверждённых порций',()=>{
 const bad={formulaId:'grudnoe-moloko',feeds:['','25','25','25','25','25','25','25'],fm85:[1,0,0,0,0,0,0,0]};
 for(const p of [{...milk(),...bad},{...milk(),extraFeeds:[{...bad,id:'bad',route:''}]}]){
  const {work}=sheets(p,false);
  const row=work.at(-1);
  assert.equal(row.fm85.marks,null);
  assert.match(row.instruction,/FM 85 · проверьте порции/);
  assert.doesNotMatch(row.fm85.instruction,/09:00/);
 }
});
