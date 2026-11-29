import type { Analytics } from 'firebase/analytics';
import { FUNNEL_EVENTS, validateFunnelPayload, type FunnelEvent, type FunnelParams } from './funnelEvents';

export const ANALYTICS_CONSENT_KEY = 'pva_analytics_consent_v1';
export const ANALYTICS_CONSENT_CHANGE = 'pva-analytics-consent-changed';
export type AnalyticsConsent = 'granted'|'denied'|null;

let analyticsPromise: Promise<Analytics|null>|null = null;
const recordedOnce = new Set<FunnelEvent>();

export function readAnalyticsConsent(): AnalyticsConsent {
  if (typeof window === 'undefined') return null;
  try {
    const saved = window.localStorage.getItem(ANALYTICS_CONSENT_KEY);
    return saved==='granted'||saved==='denied'?saved:null;
  } catch {
    return null; // Sem armazenamento local, não é possível assumir consentimento.
  }
}

async function getConsentedAnalytics(): Promise<Analytics|null> {
  if (readAnalyticsConsent() !== 'granted') return null;
  if (!analyticsPromise) {
    analyticsPromise = (async () => {
      try {
        // Importar o SDK SOMENTE após consentimento (modo básico).
        const sdk = await import('firebase/analytics');
        if (!await sdk.isSupported()) return null;
        const { app } = await import('../firebase');
        if (readAnalyticsConsent() !== 'granted') return null;
        const instance=sdk.getAnalytics(app);
        // Consentimento APENAS para análise de uso, nunca para publicidade.
        sdk.setConsent({
          analytics_storage:'granted',
          ad_storage:'denied',
          ad_user_data:'denied',
          ad_personalization:'denied',
        });
        sdk.setAnalyticsCollectionEnabled(instance,true);
        return instance;
      } catch {
        return null; // Analytics nunca deve interromper a jornada do usuário.
      }
    })();
  }
  return analyticsPromise;
}

export function updateAnalyticsConsent(choice: Exclude<AnalyticsConsent,null>):void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ANALYTICS_CONSENT_KEY,choice);
  } catch {
    return; // Falha de armazenamento: não persistir nem habilitar coleta.
  }
  if(choice==='denied' && analyticsPromise) {
    void analyticsPromise.then(async analytics=>{
      if (analytics) {
        const sdk=await import('firebase/analytics');
        sdk.setConsent({
          analytics_storage:'denied',
          ad_storage:'denied',
          ad_user_data:'denied',
          ad_personalization:'denied',
        });
        sdk.setAnalyticsCollectionEnabled(analytics,false);
      }
    }).catch(()=>undefined);
  }
  if(choice==='granted' && analyticsPromise) {
    void analyticsPromise.then(async analytics=>{
      if(analytics && readAnalyticsConsent()==='granted') {
        const sdk=await import('firebase/analytics');
        sdk.setConsent({
          analytics_storage:'granted',
          ad_storage:'denied',
          ad_user_data:'denied',
          ad_personalization:'denied',
        });
        sdk.setAnalyticsCollectionEnabled(analytics,true);
      }
    }).catch(()=>undefined);
  }
  window.dispatchEvent(new Event(ANALYTICS_CONSENT_CHANGE));
}

export function openAnalyticsConsentSettings():void {
  if (typeof window!=='undefined') window.dispatchEvent(new Event('pva-open-analytics-consent'));
}

/** Fila de eventos apenas opt-in; coleta-se somente valores de enumeração permitidos. */
export function trackFunnelEvent(name:FunnelEvent,fields:FunnelParams={}):boolean {
  if(readAnalyticsConsent()!=='granted' || !validateFunnelPayload(name,fields))return false;
  void getConsentedAnalytics().then(async analytics=>{
    if(!analytics || readAnalyticsConsent()!=='granted')return;
    const sdk=await import('firebase/analytics');
    if(readAnalyticsConsent()==='granted')sdk.logEvent(analytics,name,fields);
  }).catch(()=>undefined);
  return true;
}

export function trackFunnelEventOnce(name:FunnelEvent,fields:FunnelParams={}):void {
  if (recordedOnce.has(name))return;
  if(trackFunnelEvent(name,fields))recordedOnce.add(name);
}

export function getFunnelEventNames():readonly FunnelEvent[] { return FUNNEL_EVENTS; }
