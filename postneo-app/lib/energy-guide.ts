import {numeric,type Inputs} from './tpn.ts';

// Separate reference populations. Do not prescribe by day, interpolate, or add PN and EN targets.
export const pnTargets=[
 {label:'Старт ПП',pre:'40–60',term:'40–60'},
 {label:'Цель ПП',pre:'90–120',term:'85–100'},
] as const;
export const gaExamples=[
 ['< 28',125],['28–31',125],['32–33',130],['34–36',127],['37–38',115],['39–41',110],
] as const;
export function energyContext(p:Pick<Inputs,'day'|'gestation'|'gestationDays'|'birthWeight'>){
 const weeks=numeric(p.gestation),days=numeric(p.gestationDays||'0'),age=numeric(p.day),bw=numeric(p.birthWeight);
 const ga=weeks!==null&&Number.isInteger(weeks)&&weeks>=22&&weeks<=41&&days!==null&&Number.isInteger(days)&&days>=0&&days<=6?weeks:null;
 const day=age!==null&&Number.isInteger(age)&&age>=1?age:null;
 const pre=ga===null?null:ga<37;
 return {ga,day,pre,bw,early:day===null?null:day<=4,
   espghanGroup:pre===true&&bw!==null&&bw>0&&bw<1800};
}
