import { ActivatedRouteSnapshot } from '@angular/router';

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeSegment(segment: string): string {
  // ids (GUID o numéricos) y cualquier cosa parecida a un email no se envían a la analítica.
  return GUID.test(segment) || /^\d+$/.test(segment) || segment.includes('@') ? ':id' : segment;
}

/** Endpoint de la API sin origen, query ni ids: https://host/api/Users/3f…?x=1 → /api/Users/:id */
export function normalizeApiEndpoint(url: string, apiUrl: string): string {
  let path = url.split('#')[0].split('?')[0];
  if (apiUrl && path.startsWith(apiUrl)) {
    path = path.slice(apiUrl.length);
  } else {
    try {
      path = new URL(path, window.location.origin).pathname;
    } catch {
      // Se deja tal cual.
    }
  }
  const segments = path.split('/').filter(Boolean).map(normalizeSegment);
  return `/${segments.join('/')}`;
}

/**
 * Plantilla de la ruta activa, con los parámetros como `:nombre` (nunca sus valores):
 * #/auth/change-password/abc123 → /auth/change-password/:recoveryCode
 */
export function routeTemplate(root: ActivatedRouteSnapshot): string {
  const parts: string[] = [];
  let node: ActivatedRouteSnapshot | null = root;
  while (node) {
    const path = node.routeConfig?.path;
    if (path && path !== '**') {
      parts.push(path);
    } else if (path === '**') {
      parts.push('not-found');
    }
    node = node.firstChild;
  }
  return `/${parts.join('/')}`;
}
