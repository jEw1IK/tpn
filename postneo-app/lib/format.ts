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
/** Calculated rate. Displaying an estimate must never silently set a pump step. */
export function rateNumber(value:Quantity):string{
 if(value==null||value<0.1)return medicineNumber(value);
 const exact=medicineNumber(value);
 if(!exact.startsWith('≈'))return exact;
 return medicineNumber(value,value<1?4:3);
}
export function formatConcentration(mgPerMl:Quantity):string{
 if(mgPerMl==null||!Number.isFinite(mgPerMl))return '—';
 if(mgPerMl>0&&mgPerMl<0.1)return medicineNumber(mgPerMl*1000)+' мкг/мл';
 return medicineNumber(mgPerMl)+' мг/мл';
}
