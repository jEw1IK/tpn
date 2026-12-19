import type {Inputs} from './tpn.ts';

// Keyed by product, not just concentration. Energy per mL includes the formulation's excipients.
export const lipidProducts=[
 {name:'Липоплюс 20%',percent:'20',kcalPerMl:1.91},
 {name:'СМОФлипид 20%',percent:'20',kcalPerMl:2},
 {name:'Интралипид 20%',percent:'20',kcalPerMl:2},
 {name:'Интралипид 10%',percent:'10',kcalPerMl:1.1},
] as const;
export const energyVersion='total-v1' as const;
export function energyDraft(p:Inputs,lipidProduct:string):Inputs{
 if(p.energyVersion===energyVersion&&p.lipidProduct===lipidProduct)return p;
 return {...p,energyVersion,lipidProduct};
}

type Value=number|null;
type Legacy={glucoseKcal:Value;fatKcal:Value;enteralKcal:Value;parenteralKcal:Value;totalKcal:Value;perKg:Value};
type EnergyInput={
 signed:boolean;prior:Legacy;kg:Value;aaGrams:Value;glucoseGrams:Value;fatMl:Value;fatPercent:Value;
 carrierMl:Value;dipeptivenMl:Value;enteral:Value;
};
const finite=(x:Value)=>x!==null&&Number.isFinite(x)&&x>=0?x:null;
const scale=(v:Value,coefficient:number)=>v===null?null:finite(v*coefficient);
function sum(...values:Value[]):Value{
 let result=0;
 for(const n of values){if(n===null)return null;result+=n;}
 return finite(result);
}

/** КР РФ по РДС, 2025, А3.3.2. Only prescribed residual IV grams plus the full energy
 * of the feeds. The subtraction threshold is part of dose planning, not this sum.
 * Read-only with respect to the calculated prescription and original signed inputs. */
export function nutritionEnergy(p:Inputs,a:EnergyInput){
 if(a.signed&&p.energyVersion!==energyVersion){
  return {...a.prior,legacy:true,missingLipid:false,aminoKcal:null,carrierKcal:null,dipeptideKcal:null,lipidFactor:null};
 }
 const product=lipidProducts.find(x=>x.name===p.lipidProduct&&Number(x.percent)===a.fatPercent);
 const missingLipid=(a.fatMl??0)>0&&!product;
 const fatKcal=a.fatMl===0?0:product?scale(a.fatMl,product.kcalPerMl):null;
 const glucoseKcal=scale(a.glucoseGrams,4);
 const aminoKcal=scale(a.aaGrams,4);
 // The carrier is deducted from the available volume and is not included in glucoseGrams.
 const carrierFactor=p.carrier==='Глюкоза 5%'?0.05:p.carrier==='Глюкоза 10%'?0.1:0;
 const carrierKcal=scale(a.carrierMl,4*carrierFactor);
 const dipeptideKcal=scale(a.dipeptivenMl,0.2*4);
 const enteralKcal=finite(a.enteral);
 const parenteralKcal=sum(glucoseKcal,aminoKcal,fatKcal,carrierKcal,dipeptideKcal);
 const totalKcal=sum(parenteralKcal,enteralKcal);
 const perKg=totalKcal!==null&&a.kg!==null&&a.kg>0?finite(totalKcal/a.kg):null;
 return {legacy:false,missingLipid,glucoseKcal,aminoKcal,fatKcal,carrierKcal,dipeptideKcal,
  lipidFactor:product?.kcalPerMl??null,parenteralKcal,enteralKcal,totalKcal,perKg};
}
