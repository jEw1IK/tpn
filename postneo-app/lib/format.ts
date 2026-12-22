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
// Keep precision metadata separate from the text: printed orders use it to
// retain the prescribed dose per kg even when the displayed mass is rounded.
function displayNumber(value:Quantity,digits=6){
 if(value==null||!Number.isFinite(value)||value<0)return {text:'—',rounded:false};
 if(value===0)return {text:'0',rounded:false};
 const step=10**-digits;
 const format=(n:number)=>n.toLocaleString('ru-RU',{useGrouping:false,maximumFractionDigits:digits});
 if(value<step*(1-1e-12))return {text:'< '+format(step),rounded:true};
 const text=format(value);
 return {text,rounded:Math.abs(Number(text.replace(',','.'))-value)>Number.EPSILON*16*value};
}
export function medicineNumber(value:Quantity,digits=6):string{
 return displayNumber(value,digits).text;
}
/** Ignore only binary noise when deciding whether a draw-up volume is exact. */
export function exactTenths(value:number):boolean{
 return Number.isFinite(value)&&Math.abs(Math.round(value*10)/10-value)<=Number.EPSILON*16*Math.abs(value);
}
/** One decimal for display only. Never feed an estimate back into a calculation. */
function displayTenths(value:Quantity){
 if(value!=null&&value>0&&value<0.1&&!exactTenths(value))return {text:'< 0,1',rounded:true};
 // Remove floating-point noise around a half step (e.g. 0.35 - 0.2).
 return displayNumber(value==null?null:Number(value.toPrecision(15)),1);
}
export function volumeNumber(value:Quantity):string{
 return displayTenths(value).text;
}
// Match the existing pump check. Never hide a change of 5% or more
// behind a rounded rate, or replace a manually prescribed setting.
function largeShift(value:number):boolean{
 return value>0&&Math.abs(Math.round(value*10)/10-value)>=value*(0.05-1e-12);
}
function doseValue(value:Quantity,unit:string){
 if(unit==='мл')return displayTenths(value);
 if(value==null||value<0.1||largeShift(value)||!['мг','мкг','гр'].includes(unit))return displayNumber(value);
 return displayTenths(value);
}
export function doseNumber(value:Quantity,unit:string):string{
 return doseValue(value,unit).text;
}
/** Convert a small mass together with its label, never just the number. */
export function doseDisplay(value:Quantity,unit='мг',prescribed=false){
 if(!prescribed&&value!=null&&value>0&&unit==='мг'&&((value<0.1&&!exactTenths(value))||largeShift(value))){
  value*=1000;
  unit='мкг';
 }
 const {text,rounded}=prescribed?displayNumber(value):doseValue(value,unit);
 return {text:text+' '+unit,rounded};
}
export function formatDose(value:Quantity,unit='мг',prescribed=false):string{
 return doseDisplay(value,unit,prescribed).text;
}
// The displayed step never changes the prescribed volume or the calculation.
export const pumpMinMlPerHour=0.1;
export const pumpRate=(rate:number)=>Math.round(Number(rate.toPrecision(15))*10)/10;
export function rateNumber(value:Quantity,prescribed=false):string{
 return prescribed?medicineNumber(value):volumeNumber(value);
}
// A drug syringe may be titrated by rate. Keep a manual setting or a rate
// where a tenth would hide a major dose change, including sub-step settings.
export function medicationRateNumber(value:Quantity,prescribed=false):string{
 return rateNumber(value,prescribed||(value!=null&&(value<pumpMinMlPerHour||largeShift(value))));
}
/** For nutrition, distinguish the planned volume from the result at the displayed pump step. */
export function pumpImpact(rate:Quantity,ml:Quantity,hours:Quantity):string{
 if(rate==null||ml==null||hours==null||![rate,ml,hours].every(Number.isFinite)||ml<=0||hours<=0||rate<=0||exactTenths(rate))return '';
 if(rate<pumpMinMlPerHour)return 'Скорость ниже шага помпы 0,1 мл/ч';
 const step=pumpRate(rate),projected=step*hours;
 if(volumeNumber(projected)===volumeNumber(ml))return '';
 const at=`При ${rateNumber(rate)} мл/ч`;
 if(projected<ml)return `${at} за ${medicineNumber(hours)} ч выйдет ${volumeNumber(projected)} мл`;
 const minutes=Math.round(ml/step*60);
 const duration=minutes<1?'< 1 мин':[minutes>=60?`${Math.floor(minutes/60)} ч`:'',minutes%60?`${minutes%60} мин`:''].filter(Boolean).join(' ');
 return `${at} объёма хватит на ${duration}`;
}
export function formatConcentration(mgPerMl:Quantity):string{
 if(mgPerMl==null||!Number.isFinite(mgPerMl))return '—';
 return formatDose(mgPerMl)+'/мл';
}
