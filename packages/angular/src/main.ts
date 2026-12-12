import themes from 'devextreme/ui/themes';
import { loadMessages, locale } from 'devextreme/localization';
import esMessages from 'devextreme/localization/messages/es.json';
import ptMessages from 'devextreme/localization/messages/pt.json';
import { enableProdMode } from '@angular/core';
import { platformBrowserDynamic } from '@angular/platform-browser-dynamic';

import { AppModule } from './app/app.module';
import { environment } from './environments/environment';
import { applyVizPalette } from './app/theme/viz-palette';
import { ocultarSplash } from './app/core/brand/splash';
import { escucharInstalacion } from './app/core/pwa/instalacion';

// "Instalar app" (SPEC 11, P6): beforeinstallprompt puede llegar antes de que Angular arranque.
escucharInstalacion();

if (environment.production) {
  enableProdMode();
}

applyVizPalette();

// Idioma de DevExtreme (mensajes, fechas y números) = idioma de este build (@angular/localize).
loadMessages(esMessages);
loadMessages(ptMessages);
// Textos que el paquete de idiomas de DevExtreme trae en inglés o mal traducidos: el nombre accesible del chevron que
// muestra las columnas ocultas de una fila (SPEC 10) y el botón cerrar de los popups, que en es.json es "Cerca".
loadMessages({
  [$localize.locale || 'es']: {
    'dxDataGrid-ariaAdaptiveExpand': $localize`Ver los datos ocultos de la fila`,
    'dxDataGrid-ariaAdaptiveCollapse': $localize`Ocultar los datos de la fila`,
    Close: $localize`Cerrar`,
  },
});
locale($localize.locale || 'es');

themes.initialized(() => {
  platformBrowserDynamic().bootstrapModule(AppModule)
    .then(() => ocultarSplash())
    .catch((err) => {
      // Sin check: la app no arrancó (la pantalla se funde igual para no tapar el error).
      ocultarSplash({ listo: false });
      console.error(err);
    });

});

