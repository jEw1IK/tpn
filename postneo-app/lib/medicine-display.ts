import {takesDilution} from './directory.ts';
import {numeric,type Medicine,type MedResult} from './tpn.ts';
import {medicineNumber,volumeNumber,exactTenths} from './format.ts';

// WHO TRS 1067, Annex 8, p. 243. Report the dose and final volume without
// a direct draw-up instruction for stock volumes below 0.1 mL.
// https://cdn.who.int/media/docs/default-source/medicines/norms-and-standards/guidelines/trs-1067/trs-1067---annex-8.pdf
export const caffeineBenzoate='analeptic-kofein-benzoat-na-20';
export function preparationDisplay(m:Medicine,res:MedResult,loading=false){
 const stock=numeric(m.stock);
 const ml=!takesDilution(m.route)||res.kind==='blood'?null:
  loading?(stock&&res.loadingMg!=null?res.loadingMg/stock:null):res.stockMl;
 // The card may show an estimate. Only write a draw-up instruction if the
 // prescribed mass can be represented exactly in tenths of a mL.
 const doseOnly=ml!==null&&ml>0&&!exactTenths(ml);
 const small=ml!==null&&ml<0.1&&doseOnly;
 const math=ml!==null&&stock?`Расчёт при ${medicineNumber(stock)} мг/мл · ${volumeNumber(ml)} мл`:'';
 return {small,doseOnly,math,ml};
}
