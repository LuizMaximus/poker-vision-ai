import test from 'node:test';
import assert from 'node:assert/strict';
import {FUNNEL_EVENTS,validateFunnelPayload} from './funnelEvents';
import {ANALYTICS_CONSENT_KEY, readAnalyticsConsent,trackFunnelEvent,updateAnalyticsConsent} from './funnelAnalytics';

test('taxonomia possui nomes válidos para eventos GA4, sem nomes duplicados',()=>{
  assert.equal(FUNNEL_EVENTS.length,12);
  assert.equal(new Set(FUNNEL_EVENTS).size,FUNNEL_EVENTS.length);
  for(const name of FUNNEL_EVENTS)assert.match(name,/^[a-z][a-z0-9_]{1,39}$/);
});

test('o funil permite somente valores de enumeração pré-aprovados',()=>{
  assert.equal(validateFunnelPayload('pva_signup_success',{auth_method:'google'}),true);
  assert.equal(validateFunnelPayload('pva_checkout_click',{plan:'mensal'}),true);
  assert.equal(validateFunnelPayload('pva_first_analysis',{analysis_mode:'preflop'}),true);
  assert.equal(validateFunnelPayload('pva_landing_view',{}),true);
  assert.equal(validateFunnelPayload('register',{auth_method:'email'}),false);
  assert.equal(validateFunnelPayload('pva_checkout_click',{plan:'custom'}),false);
});

test('PII, cartas, identificadores e valores não podem ser enviados no payload',()=>{
  for(const fields of [
    {email:'pessoa@example.com'},
    {user_id:'123'},
    {cards:['As','Ad']},
    {hero_hand:'As Ad'},
    {analysis_text:'call com AA'},
    {payment_id:'12345'},
    {url:'/?email=pessoa@example.com'},
    {plan:'mensal',email:'pessoa@example.com'},
    {plan:29.90},
    {entry_point:'hero',stackBB:10},
  ])assert.equal(validateFunnelPayload('pva_checkout_click',fields),false,JSON.stringify(fields));
});

test('sem browser e sem consentimento, coleta de eventos permanece desativada',()=>{
  assert.equal(readAnalyticsConsent(),null);
  assert.equal(trackFunnelEvent('pva_landing_view'),false);
});

test('recusa explícita continua bloqueando a coleta sem importar SDK',()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'window');
  const values=new Map<string,string>();
  Object.defineProperty(globalThis,'window',{value:{
    localStorage:{
      getItem:(key:string)=>values.get(key)??null,
      setItem:(key:string,value:string)=>{values.set(key,value);},
    },
    dispatchEvent:()=>true,
  },configurable:true});
  try{
    assert.equal(readAnalyticsConsent(),null);
    updateAnalyticsConsent('denied');
    assert.equal(values.get(ANALYTICS_CONSENT_KEY),'denied');
    assert.equal(readAnalyticsConsent(),'denied');
    assert.equal(trackFunnelEvent('pva_checkout_click',{plan:'mensal'}),false);
  }finally{
    if(original)Object.defineProperty(globalThis,'window',original);
    else Reflect.deleteProperty(globalThis,'window');
  }
});
