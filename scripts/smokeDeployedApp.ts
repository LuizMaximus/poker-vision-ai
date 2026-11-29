/**
 * Read-only, unauthenticated end-to-end smoke checks against a deployed Render app.
 * Never sends user credentials, invokes checkout, or touches the Firestore database.
 * Run only after deploying the revision under test.
 */
const base = (process.env.TARGET_URL || 'https://poker-vision-ai.onrender.com').replace(/\/+$/, '');
const expected = process.env.EXPECTED_SHA || process.env.GITHUB_SHA || '';
if (!/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(base)) {
  throw new Error('TARGET_URL inválida. Exigido HTTPS sem caminho.');
}
if (!/^[a-f0-9]{40}$/.test(expected)) {
  throw new Error('Defina EXPECTED_SHA ou GITHUB_SHA com SHA de 40 caracteres.');
}
const checks: string[] = [];
function ensure(condition:unknown, message:string): asserts condition {
  if (!condition) throw new Error(message);
}
async function request(path:string, options:RequestInit={}) {
  const response=await fetch(base+path,{
    ...options, signal:AbortSignal.timeout(90_000),
    headers:{'Accept':'application/json',...(options.headers||{})},
    cache:'no-store',
  });
  const text=await response.text();
  let data:unknown;
  try { data=JSON.parse(text); } catch { data=null; }
  return {status:response.status,contentType:response.headers.get('content-type'),text,data};
}
function action(out:Awaited<ReturnType<typeof request>>):string {
  const result=out.data as {action?:unknown};
  return typeof result?.action==='string'?result.action:'';
}
const hand={
  heroHand:['Ks','5s'],board:[],position:'BTN',tableSize:6,
  stackDepth:'low',stackBB:5,actionToHero:'unopened',gameMode:'MTT',
  anteTotalBB:0,anteStructure:'none',referenceEqualStacks:true,
};
try {
  console.log('Checking public deployment:',base);
  console.log('Expected GitHub revision:',expected);
  // O push GitHub e o deploy Render podem ocorrer em paralelo.
  // Aguardar a revisão desejada em vez de falhar imediatamente por race condition.
  const waitSeconds=Number(process.env.DEPLOY_WAIT_SECONDS||240);
  ensure(Number.isFinite(waitSeconds)&&waitSeconds>=0&&waitSeconds<=600,
    'DEPLOY_WAIT_SECONDS inválido');
  const deadline=Date.now()+waitSeconds*1000;
  let verified=false;
  let detail='Sem resposta da rota /api/health.';
  do {
    try {
      const healthy=await request('/api/health');
      if(healthy.status===200&&typeof healthy.data==='object'&&healthy.data!==null) {
        const health=healthy.data as {status?:unknown;service?:unknown;revision?:unknown};
        if(health.status==='ok'&&health.service==='poker-vision-ai'&&health.revision===expected) {
          verified=true;
          break;
        }
        detail=typeof health.revision==='string'
          ? 'Render revision='+health.revision+'; GitHub='+expected
          : '/api/health não informou RENDER_GIT_COMMIT (HTTP '+healthy.status+').';
      } else {
        detail='/api/health ausente ou conteúdo inesperado (HTTP '+healthy.status+').';
      }
    } catch (e) {
      detail=e instanceof Error?e.message:String(e);
    }
    if(Date.now()>=deadline)break;
    console.log('Aguardando deploy compatível:',detail);
    await new Promise(resolve=>setTimeout(resolve,15000));
  } while(Date.now()<=deadline);
  ensure(verified,
    'Deploy não confirmado dentro da janela: '+detail+'. Verifique domínio, status Live, branch, auto-deploy, logs e RENDER_GIT_COMMIT.');
  checks.push('Health e commit Render correspondem exatamente ao GitHub.');

  const html=await fetch(base+'/',{signal:AbortSignal.timeout(90_000),cache:'no-store'});
  const body=await html.text();
  ensure(html.status===200 && body.includes('id="root"'),
    'A página do React não foi servida corretamente. HTTP '+html.status);
  checks.push('Página inicial React carregada (HTTP 200).');

  const firstIn=await request('/api/poker/calculate',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(hand),
  });
  ensure(firstIn.status===200 && action(firstIn)==='ALL-IN',
    'First-in MTT 6-max BTN K5s 5BB sem ante: esperado ALL-IN da fonte; HTTP='+
      firstIn.status+' action='+action(firstIn));
  checks.push('Consulta pública first-in 6-max licenciada respondeu ALL-IN.');

  const bbAnte=await request('/api/poker/calculate',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({
      ...hand,heroHand:['Ks','5s'],position:'UTG2',tableSize:9,
      anteTotalBB:1,anteStructure:'bb-ante',
    }),
  });
  ensure(bbAnte.status===200 && action(bbAnte)==='ALL-IN',
    '9-max UTG2 BBA 1BB: esperado ALL-IN de referência; HTTP='+
      bbAnte.status+' action='+action(bbAnte));
  checks.push('Consulta pública 9-max BB-ante 1BB respondeu ALL-IN.');

  // Em 9–12BB o dataset é somente árvore shove/fold, sem minraises:
  // não converter suas classificações em recomendações de all-in.
  const deeperStudy=await request('/api/poker/calculate',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...hand,stackBB:10,heroHand:['As','Ad']}),
  });
  ensure(deeperStudy.status===200 && action(deeperStudy)==='ESTUDO',
    'Consulta 10BB deve responder ESTUDO (sem all-in automático); HTTP='+
      deeperStudy.status+' action='+action(deeperStudy));
  checks.push('Consulta 10BB sem ante responde ESTUDO, não ALL-IN.');

  const bbaStudy=await request('/api/poker/calculate',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...hand,stackBB:12,heroHand:['As','Ad'],tableSize:9,
      position:'UTG2',anteTotalBB:1,anteStructure:'bb-ante'}),
  });
  ensure(bbaStudy.status===200 && action(bbaStudy)==='ESTUDO',
    'Consulta 12BB 9-max com BB Ante deve responder ESTUDO; HTTP='+
      bbaStudy.status+' action='+action(bbaStudy));
  checks.push('Consulta 12BB 9-max BBA responde ESTUDO, sem all-in automático.');

  const excluded=await request('/api/poker/calculate',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...hand,position:'MP',tableSize:9}),
  });
  ensure(excluded.status===200 && action(excluded)==='AGUARDANDO',
    'MP local 9-max não deve receber indevidamente range MP da fonte; resultado='+action(excluded));
  checks.push('MP local 9-max excluído da tabela por posição incompatível.');

  const badAnte=await request('/api/poker/calculate',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...hand,anteTotalBB:1,anteStructure:'other'}),
  });
  ensure(badAnte.status===200 && action(badAnte)==='AGUARDANDO',
    'Ante individual com total 1BB não deve ativar BBA: resultado='+action(badAnte));
  checks.push('Antes individuais não acionam indevidamente ranges BBA.');

  const noAuth=await request('/api/poker/calculate',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({
      ...hand,referenceEqualStacks:false,
      board:['2c','3h','4d'],potBB:9,callBB:3,
    }),
  });
  ensure(noAuth.status===401,
    'Pós-flop deve bloquear acesso anônimo (HTTP 401); retornou '+noAuth.status);
  checks.push('Pós-flop segue protegido por autenticação (HTTP 401).');

  const malformed=await request('/api/poker/calculate',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...hand,gameMode:'SPIN',tableSize:9,referenceEqualStacks:false}),
  });
  ensure(malformed.status===400,
    'SPIN 9-max inválido deveria retornar HTTP 400; retornou '+malformed.status);
  checks.push('Backend rejeita mesa incompatível com Spin (HTTP 400).');

  console.log('PASSED',checks.length,'of',checks.length,'smoke checks');
  for(const item of checks)console.log('PASS:',item);
} catch(error) {
  console.error('FAILED after',checks.length,'checks');
  for(const item of checks)console.log('PASS:',item);
  console.error(error instanceof Error?error.message:String(error));
  process.exitCode=1;
}
