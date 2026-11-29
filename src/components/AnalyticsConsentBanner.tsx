import {useEffect,useState} from 'react';
import {
  readAnalyticsConsent, updateAnalyticsConsent,
  ANALYTICS_CONSENT_CHANGE, trackFunnelEventOnce,
} from '../utils/funnelAnalytics';

/**
 * GA4 não é importado antes de o visitante escolher "Permitir".
 * A escolha pode ser alterada a qualquer momento via link de preferências.
 */
export function AnalyticsConsentBanner() {
  const [consent,setConsent]=useState(readAnalyticsConsent);
  const [visible,setVisible]=useState(()=>readAnalyticsConsent()===null);

  useEffect(()=>{
    const refresh=()=>setConsent(readAnalyticsConsent());
    const open=()=>setVisible(true);
    window.addEventListener(ANALYTICS_CONSENT_CHANGE,refresh);
    window.addEventListener('pva-open-analytics-consent',open);
    return ()=>{
      window.removeEventListener(ANALYTICS_CONSENT_CHANGE,refresh);
      window.removeEventListener('pva-open-analytics-consent',open);
    };
  },[]);

  const choose=(value:'granted'|'denied')=>{
    updateAnalyticsConsent(value);
    setConsent(value);
    setVisible(false);
    // Registrar a página inicial apenas se o usuário consentir enquanto ela está visível.
    if(value==='granted' && document.getElementById('pva-landing')){
      trackFunnelEventOnce('pva_landing_view');
    }
  };

  if(!visible)return null;
  return (
    <div role="dialog" aria-label="Preferências de métricas" aria-modal="false"
      className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-5 sm:max-w-md z-[150] rounded-2xl bg-[#0c2419] border border-emerald-500/60 shadow-2xl p-4 text-slate-100">
      <p className="text-sm font-bold mb-2 text-amber-300">Métricas opcionais</p>
      <p className="text-xs leading-relaxed text-slate-200 mb-3">
        Podemos usar Google Analytics para entender visitas, cadastros e uso do Poker Vision AI.
        Somente com sua permissão. Não enviamos e-mails, cartas ou detalhes das análises.
        Você pode mudar de ideia depois.
      </p>
      <div className="flex gap-2 flex-wrap">
        <button type="button" onClick={()=>choose('denied')}
          className="px-3 py-2 rounded-lg border border-emerald-700 text-sm font-semibold">
          Não permitir
        </button>
        <button type="button" onClick={()=>choose('granted')}
          className="px-3 py-2 rounded-lg bg-amber-400 text-slate-950 text-sm font-bold">
          Permitir métricas
        </button>
        {consent!==null && <button type="button" onClick={()=>setVisible(false)}
          className="px-3 py-2 text-xs text-slate-300 underline">Fechar</button>}
      </div>
    </div>
  );
}
