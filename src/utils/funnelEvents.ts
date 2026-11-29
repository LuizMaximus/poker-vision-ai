/**
 * Taxonomia fechada para auditoria do funil. Não aceitar atributos arbitrários:
 * nunca enviar cartas, email, identificadores de conta, valores de apostas, URLs
 * com querystring ou explicações estratégicas ao Analytics.
 */
export const FUNNEL_EVENTS = [
  'pva_landing_view',
  'pva_free_open',
  'pva_signup_intent',
  'pva_signup_view',
  'pva_signup_success',
  'pva_email_verified',
  'pva_trial_access',
  'pva_first_analysis',
  'pva_upgrade_view',
  'pva_checkout_click',
  'pva_checkout_redirect',
  'pva_checkout_error',
] as const;

export type FunnelEvent = typeof FUNNEL_EVENTS[number];

const ALLOWED_PARAMS = {
  entry_point: ['header','hero','free_app','pricing','study','auth'] as const,
  auth_method: ['email','google'] as const,
  plan: ['mensal','semestral','anual'] as const,
  analysis_mode: ['preflop','postflop'] as const,
} as const;

export type FunnelParams = {
  [K in keyof typeof ALLOWED_PARAMS]?: typeof ALLOWED_PARAMS[K][number];
};

export function validateFunnelPayload(
  name: unknown,
  fields: unknown,
): fields is FunnelParams {
  if (typeof name !== 'string' || !FUNNEL_EVENTS.includes(name as FunnelEvent)) return false;
  if (fields === null || typeof fields !== 'object' || Array.isArray(fields)) return false;
  return Object.entries(fields).every(([key,value]) => {
    if (!Object.hasOwn(ALLOWED_PARAMS,key)) return false;
    const options = ALLOWED_PARAMS[key as keyof typeof ALLOWED_PARAMS] as readonly string[];
    return typeof value === 'string' && options.includes(value);
  });
}
