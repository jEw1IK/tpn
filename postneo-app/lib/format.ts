/** General summaries use hundredths. Drug quantities and rates have their own presentation. */
export const maxDisplayDigits=2;
/** Keep positive values visible when the selected display precision is too small. */
export function formatNumber(value:number|null|undefined,digits=2):string {
 if(value==null||!Number.isFinite(value))return '—';
 digits=Math.min(digits,maxDisplayDigits);
 const format=(n:number)=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:digits}).format(n);
 const threshold=10**-digits;
 if(value!==0&&Math.abs(value)<threshold)return (value>0?'< ': '> −')+format(threshold);
 return format(Object.is(value,-0)?0:value);
}

type Quantity=number|null|undefined;
/** Use the engine value once. Don't round mg before converting to mL or render a positive quantity as 0. */
export function medicineNumber(value:Quantity,digits=6):string{
 if(value==null||!Number.isFinite(value)||value<0)return '—';
 if(value===0)return '0';
 const step=10**-digits;
 const format=(n:number)=>n.toLocaleString('ru-RU',{useGrouping:false,maximumFractionDigits:digits});
 if(value<step*(1-1e-12))return '< '+format(step);
 const result=format(value);
 return Math.abs(Number(result.replace(',','.'))-value)>Number.EPSILON*16*value?'≈'+result:result;
}
/** Ignore only binary noise when deciding whether a draw-up volume is exact. */
export function exactTenths(value:number):boolean{
 return Number.isFinite(value)&&Math.abs(Math.round(value*10)/10-value)<=Number.EPSILON*16*Math.abs(value);
}
/** One decimal for display only. Never feed an estimate back into a calculation. */
export function volumeNumber(value:Quantity):string{
 if(value==null||!Number.isFinite(value)||value<0)return '—';
 if(value>0&&value<0.1&&!exactTenths(value))return '< 0,1';
 // Remove floating-point noise around a half step (e.g. 0.35 - 0.2).
 return medicineNumber(Number(value.toPrecision(15)),1);
}
// Match the existing pump check. Never hide a change of 5% or more
// behind a rounded rate, or replace a manually prescribed setting.
function largeShift(value:number):boolean{
 return value>0&&Math.abs(Math.round(value*10)/10-value)>=value*(0.05-1e-12);
}
export function doseNumber(value:Quantity,unit:string):string{
 if(unit==='мл')return volumeNumber(value);
 if(value==null||value<0.1||largeShift(value)||!['мг','мкг','гр'].includes(unit))return medicineNumber(value);
 return volumeNumber(value);
}
/** Convert a small mass together with its label, never just the number. */
export function formatDose(value:Quantity,unit='мг',prescribed=false):string{
 if(prescribed)return medicineNumber(value)+' '+unit;
 if(value!=null&&value>0&&unit==='мг'&&((value<0.1&&!exactTenths(value))||largeShift(value)))return doseNumber(value*1000,'мкг')+' мкг';
 return doseNumber(value,unit)+' '+unit;
}
export function rateNumber(value:Quantity,prescribed=false):string{
 if(prescribed||value==null||value<0.1||largeShift(value))return medicineNumber(value);
 return volumeNumber(value);
}
export function formatConcentration(mgPerMl:Quantity):string{
 if(mgPerMl==null||!Number.isFinite(mgPerMl))return '—';
 return formatDose(mgPerMl)+'/мл';
}
