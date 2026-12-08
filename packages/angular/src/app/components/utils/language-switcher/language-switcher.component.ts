import { Component, Input, NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DxDropDownButtonModule } from 'devextreme-angular/ui/drop-down-button';
import notify from 'devextreme/ui/notify';
import {
  APP_LANGUAGES, AppLang, AppLanguage, currentLang, LANG_STORAGE_KEY,
} from 'src/app/core/i18n/languages';

/** /app/es/#/ruta → /app/en/#/ruta. Devuelve null si la URL no está en la carpeta de un idioma (ng serve). */
function siblingUrl(from: AppLang, to: AppLang): string | null {
  const { pathname, hash } = window.location;
  const folder = new RegExp(`/${from}/(index\.html)?$`);
  if (!folder.test(pathname)) {
    return null;
  }
  return `${pathname.replace(folder, `/${to}/`)}${hash}`;
}

/**
 * Selector de idioma (SPEC 02, I4). Cada idioma es un build en su carpeta (/es/, /en/, /pt/):
 * cambiar de idioma recarga la app en la carpeta hermana conservando la ruta (#/...) y la sesión (cookie).
 */
@Component({
  selector: 'language-switcher',
  template: `
    <dx-drop-down-button
      class="language-switcher"
      [class.language-switcher-on-dark]="onDark"
      icon="globe"
      stylingMode="text"
      [text]="current.short"
      [items]="languages"
      keyExpr="code"
      displayExpr="label"
      [selectedItemKey]="current.code"
      [useSelectMode]="true"
      [showArrowIcon]="false"
      [dropDownOptions]="{ width: 150 }"
      [elementAttr]="{ 'aria-label': ariaLabel }"
      (onSelectionChanged)="select($event.item)"
    ></dx-drop-down-button>
  `,
})
export class LanguageSwitcherComponent {
  @Input() onDark = false;

  readonly languages = APP_LANGUAGES;

  readonly current: AppLanguage = APP_LANGUAGES.find((lang) => lang.code === currentLang())!;

  readonly ariaLabel = $localize`Idioma`;

  select(language: AppLanguage | undefined): void {
    if (!language || language.code === this.current.code) {
      return;
    }
    try {
      localStorage.setItem(LANG_STORAGE_KEY, language.code);
    } catch {
      // Sin localStorage el cambio igual funciona; solo no se recuerda.
    }

    const target = siblingUrl(this.current.code, language.code);
    if (target) {
      window.location.assign(target);
    } else {
      notify({
        message: $localize`En desarrollo cada idioma se sirve por separado: npm run start:${language.code}:idioma: (o npm run serve:build para el sitio completo).`,
        type: 'warning',
        displayTime: 6000,
      });
    }
  }
}

@NgModule({
  imports: [CommonModule, DxDropDownButtonModule],
  declarations: [LanguageSwitcherComponent],
  exports: [LanguageSwitcherComponent],
})
export class LanguageSwitcherModule { }
