// Chainage measured on the unchanged Quick-grid Interlagos geometry.
export const INTERLAGOS_HANDLING_CORNERS=Object.freeze({
 C1:Object.freeze({startM:230,apexM:320,endM:395,speedsKmh:Object.freeze([60,70,80,90,100])}),
 C3:Object.freeze({startM:475,apexM:546,endM:780,speedsKmh:Object.freeze([90,100,120,140,160,180])}),
 C6:Object.freeze({startM:1900,apexM:1988,endM:2130,speedsKmh:Object.freeze([70,80,90,100,120,140])})
});
export function handlingEntrants(corner,kmh,{offsetM=0}={}){
 if(!Object.hasOwn(INTERLAGOS_HANDLING_CORNERS,corner)||!Number.isFinite(kmh)||kmh<20||kmh>180||!Number.isFinite(offsetM)||Math.abs(offsetM)>8)throw Error('Invalid handling entry');
 return [{id:'01',sM:INTERLAGOS_HANDLING_CORNERS[corner].startM,speedMps:kmh/3.6,offsetM}];
}
