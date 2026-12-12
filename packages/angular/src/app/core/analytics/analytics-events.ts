// Eventos de producto de GA4 (SPEC 02, P5). Ningún parámetro lleva datos personales.
export interface AnalyticsEvents {
  login_attempt: Record<string, never>;
  login_success: Record<string, never>;
  login_error: { reason: 'invalid_credentials' | 'server' | 'network' };
  api_error: { endpoint: string; method: string; status: number };
  user_save: { result: 'ok' | 'error' };
  role_create: { result: 'ok' | 'error' };
  form_validation_error: { form: 'login' | 'user' | 'role' | 'cliente' | 'clave'; field: string };
  photo_upload: { result: 'ok' | 'error'; reason?: 'server' | 'network' };
  // App instalable y push (SPEC 11, P6).
  pwa_instalar: { resultado: 'aceptada' | 'rechazada' };
  push_activar: { resultado: 'activado' | 'denegado' | 'error' };
}

export type AnalyticsEventName = keyof AnalyticsEvents;

/** Motivo de error a partir del status HTTP (0 = sin red / CORS). */
export function httpFailureReason(status: number): 'invalid_credentials' | 'server' | 'network' {
  if (status === 0) {
    return 'network';
  }
  return status === 400 || status === 401 || status === 403 ? 'invalid_credentials' : 'server';
}
