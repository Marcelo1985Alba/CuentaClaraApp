import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type ConsentDecision = 'granted' | 'denied';

/** Registro guardado en localStorage['cc-consent'] (SPEC 02, P2). */
export interface ConsentRecord {
  version: number;
  analytics: ConsentDecision;
  decidedAt: string;
}

export const CONSENT_STORAGE_KEY = 'cc-consent';
/** Si cambia, se vuelve a preguntar. */
export const CONSENT_VERSION = 1;
/** La elección se recuerda 12 meses. */
export const CONSENT_MAX_AGE_DAYS = 365;

/** Decisión guardada, o null si no hay, es de otra versión o venció. */
function readStoredConsent(): ConsentRecord | null {
  try {
    const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const record = JSON.parse(raw) as Partial<ConsentRecord>;
    const decidedAt = Date.parse(record.decidedAt ?? '');
    const ageDays = (Date.now() - decidedAt) / 86_400_000;
    const valid = record.version === CONSENT_VERSION
      && (record.analytics === 'granted' || record.analytics === 'denied')
      && !Number.isNaN(decidedAt)
      && ageDays <= CONSENT_MAX_AGE_DAYS;
    return valid ? (record as ConsentRecord) : null;
  } catch {
    return null;
  }
}

/**
 * Consentimiento de cookies de analítica. Mientras no haya una decisión vigente
 * (o esté vencida, o sea de otra versión) el cartel se muestra y la analítica no se carga.
 */
@Injectable({ providedIn: 'root' })
export class ConsentService {
  private readonly recordSubject = new BehaviorSubject<ConsentRecord | null>(readStoredConsent());

  private readonly bannerSubject = new BehaviorSubject<boolean>(this.recordSubject.value === null);

  readonly record$ = this.recordSubject.asObservable();

  readonly bannerVisible$ = this.bannerSubject.asObservable();

  get decision(): ConsentDecision | null {
    return this.recordSubject.value?.analytics ?? null;
  }

  get analyticsGranted(): boolean {
    return this.decision === 'granted';
  }

  accept(): void {
    this.save('granted');
  }

  reject(): void {
    this.save('denied');
  }

  /** "Preferencias de cookies": vuelve a mostrar el cartel para cambiar la elección. */
  openPreferences(): void {
    this.bannerSubject.next(true);
  }

  closePreferences(): void {
    if (this.recordSubject.value) {
      this.bannerSubject.next(false);
    }
  }

  private save(analytics: ConsentDecision): void {
    const record: ConsentRecord = {
      version: CONSENT_VERSION,
      analytics,
      decidedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record));
    } catch {
      // Sin localStorage la decisión vale solo para esta sesión.
    }
    this.bannerSubject.next(false);
    this.recordSubject.next(record);
  }
}
