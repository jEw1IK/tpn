import {preparationDisplay} from '@/lib/medicine-display';
import type {Medicine,MedResult} from '@/lib/tpn';

export function MedicineMath({m,res}:{m:Medicine;res:MedResult}){
 if(!res.valid||res.kind==='blood')return null;
 return <>{(m.loading?[false,true]:[false]).map(loading=>{
  const {math}=preparationDisplay(m,res,loading);
  if(!math)return null;
  return <span key={String(loading)} className="med-math">
   {loading?'Нагрузка · ':''}{math}
  </span>;
 })}</>;
}
