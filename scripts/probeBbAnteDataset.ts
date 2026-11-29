import { readFileSync } from 'node:fs';
const data = JSON.parse(readFileSync(process.argv[2], 'utf8'));
console.log('BBA_METADATA='+JSON.stringify({
  version:data.version,license:data.license,attribution:data.attribution,
  model:data.model,handCount:data.hands?.length,spotCount:data.spots?.length,
  tables:[...new Set(data.spots?.map((s:{table:string})=>s.table))],
  positions:[...new Set(data.spots?.map((s:{table:string;seat:string;playersBehind:number})=>s.table+':'+s.seat+':'+s.playersBehind))],
  firstSpot:data.spots?.[0]?Object.fromEntries(Object.entries(data.spots[0]).filter(([k])=>k!=='pushFreq')):null,
}));
if(data.version!=='0.2.0' || !data.license?.includes('creativecommons.org/licenses/by/4.0') ||
   data.hands?.length!==169 || !Array.isArray(data.spots)) throw Error('BBA fonte incompatível');
const seatByTable:{[k:string]:string[]}={'6max':['UTG','CO','BTN','SB'],'9max':['UTG','MP','CO','BTN','SB']};
const output:Record<string,string>={};
for(const [table,seats] of Object.entries(seatByTable))for(const bb of [9,10,11,12])for(const seat of seats){
 const spot=data.spots.filter((s:{table:string;seat:string;stackBB:number})=>s.table===table&&s.seat===seat&&s.stackBB===bb);
 if(spot.length!==1||!Array.isArray(spot[0].pushFreq)||spot[0].pushFreq.length!==169)
    throw Error('Spot BBA ausente '+table+':'+seat+':'+bb);
 const codes=spot[0].pushFreq.map((f:number)=>f>=.95?'P':f<=.05?'F':'M').join('');
 if(!/^[PFM]{169}$/.test(codes))throw Error('Frequência inválida');
 output[table+':'+bb+':'+seat]=codes;
}
console.log('BBA_CODES='+JSON.stringify(output));
console.log('BBA_OK='+Object.keys(output).length);
