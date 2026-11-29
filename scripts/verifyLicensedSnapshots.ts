import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { handClassToCards } from '../src/utils/openPushFoldAudit';
import { lookupLicensedFirstIn } from '../src/utils/licensedPushFoldRanges';

type RawSpot={table:string;seat:string;playersBehind:number;stackBB:number;pushFreq:number[]};
type Data={version:string;license:string;model:{deadMoneyBB:number;antes:number;stackConvention:string};
  hands:string[];spots:RawSpot[]};
const [noAntePath,bbaPath]=process.argv.slice(2);
if(!noAntePath||!bbaPath)throw Error('Uso: npm run audit:licensed-snapshots -- no-ante.json bb-ante.json');
function source(path:string,version:string,antes:number,pot:number):{data:Data;sha256:string}{
  const bytes=readFileSync(path);
  const data=JSON.parse(bytes.toString('utf8')) as Data;
  if(data.version!==version || data.model?.antes!==antes || data.model?.deadMoneyBB!==pot ||
    !data.license?.includes('creativecommons.org/licenses/by/4.0') ||
    !data.model.stackConvention?.includes('before posting') || data.hands?.length!==169 ||
    new Set(data.hands).size!==169 || !Array.isArray(data.spots)) {
    throw Error('Fonte incompatível '+path);
  }
  return {data,sha256:createHash('sha256').update(bytes).digest('hex')};
}
const noAnte=source(noAntePath,'0.3.0',0,1.5);
const bba=source(bbaPath,'0.2.0',1,2.5);
if(noAnte.data.hands.join(',')!==bba.data.hands.join(','))throw Error('Ordem de classes diferente entre fontes');
const seats:Record<number,Record<string,number>>={6:{UTG:5,CO:3,BTN:2,SB:1},9:{UTG:8,MP:6,CO:3,BTN:2,SB:1}};
const summary=[];
let checked=0;
for(const [anteMode,src] of [['none',noAnte],['bb-ante',bba]] as const){
  for(const n of [6,9] as const)for(const [seat,behind] of Object.entries(seats[n])){
    for(const stackBB of [5,6,7,8,9,10,11,12]){
      const matching=src.data.spots.filter(s=>s.table===n+'max' && s.seat===seat && s.stackBB===stackBB && s.playersBehind===behind);
      if(matching.length!==1 || matching[0].pushFreq?.length!==169) throw Error('Fonte: spot ausente '+anteMode+' '+n+' '+seat+' '+stackBB);
      const spot=matching[0];
      let shove=0,mixed=0,fold=0;
      for(let i=0;i<169;i++){
        const freq=spot.pushFreq[i];
        if(typeof freq!=='number'||!Number.isFinite(freq)||freq<0||freq>1)throw Error('Frequência inválida');
        const expected=freq>=0.95?'pure-shove':freq<=0.05?'pure-fold':'mixed';
        const cards=handClassToCards(src.data.hands[i]);
        const heroSeat = n===9 && seat==='MP' ? 'UTG2' : seat;
        const found=lookupLicensedFirstIn(cards,heroSeat as 'UTG'|'UTG2'|'MP'|'CO'|'BTN'|'SB',stackBB,n,anteMode);
        if(found?.category!==expected)throw Error('Snapshot difere: '+[anteMode,n,seat,stackBB,src.data.hands[i],expected,found?.category].join(' '));
        if(expected==='pure-shove')shove++;
        else if(expected==='mixed')mixed++;
        else fold++;
        checked++;
      }
      summary.push({anteMode,tableSize:n,seat,stackBB,shove,mixed,fold});
    }
  }
}
console.log('SNAPSHOT_VERIFIED='+JSON.stringify({
  compared:checked, expected:24336,
  originalNoAnteSha256:noAnte.sha256,originalBbAnteSha256:bba.sha256,
  originalVersions:{noAnte:noAnte.data.version,bbAnte:bba.data.version},
  mismatches:0,
  spots:summary.length,
  examples:summary.filter(s=>s.stackBB===8 && (s.seat==='BTN'||s.seat==='UTG')),
}));
if(checked!==24336)throw Error('Contagem de classes não bate: '+checked);
