import List from 'devextreme/ui/list';
import Popup from 'devextreme/ui/popup';
import SelectBox from 'devextreme/ui/select_box';
import TagBox from 'devextreme/ui/tag_box';
import { CATEGORIAS_ASIGNABLES } from '../liquidaciones/categorias';

/**
 * Combos de la zona interna (SPEC 13, C2–C5 y C7), reestilando los `dx-select-box` / `dx-tag-box` de DevExtreme (y
 * el editor de las columnas con `dxo-lookup`, que es un select box):
 *
 * - C2: la lista (estilos en theme/styles/_combos.scss) y el texto sin opciones: "No hay opciones.".
 * - C3: la parte del texto que coincide con la búsqueda va en `<mark class="cc-coincidencia">`, con el criterio del
 *   filtro de DevExtreme (`contains`, sin distinguir mayúsculas; sí las tildes). Se marca sobre los nodos de texto ya
 *   pintados, así que vale también para los templates propios (el punto de color del selector de cliente) y el texto
 *   del usuario nunca se interpreta como HTML. Sin resultados: "Sin resultados para «…».".
 * - C5: con menos de 600 px de ancho **al abrir**, la lista se abre como una hoja desde abajo (`cc-combo-hoja`): velo,
 *   título con el nombre del campo, la búsqueda arriba (si el combo la tiene), opciones de 44 px y "Listo" en el tag
 *   box. El foco queda adentro (el velo de DevExtreme atrapa el Tab) y vuelve al campo al cerrarse.
 *
 * Todo se engancha en el `onShowing` por defecto de los `Popup`: la lista de un combo es un popup creado dentro del
 * elemento del editor, y ningún combo de la app fija su propio `onShowing`. Fuera de la zona interna no hace nada.
 */

/** Por debajo de este ancho (al abrir), la lista es una hoja inferior. */
export const ANCHO_HOJA = 600;

/** Espera de la búsqueda de la hoja antes de filtrar (como la de DevExtreme, un poco más corta). */
const ESPERA_BUSQUEDA_MS = 200;

type Editor = SelectBox | TagBox;

interface EstadoCombo {
  /** Texto que el usuario escribió para buscar (vacío: no hay búsqueda). */
  busqueda: string;
  /** La lista ya tiene las escuchas. */
  lista: List | null;
  /** La última apertura fue como hoja. */
  hoja: boolean;
  /** La hoja filtró la fuente de datos por su cuenta (hay que limpiarla al cerrar). */
  filtroPropio: boolean;
  reloj: number;
}

const estados = new WeakMap<Editor, EstadoCombo>();

let configurado = false;

function enZona(): boolean {
  return document.documentElement.getAttribute('data-zona') === 'app';
}

function instanciaDe(elemento: Element | null): Editor | null {
  if (!elemento) {
    return null;
  }
  const raiz = elemento.closest<HTMLElement>('.dx-tagbox, .dx-selectbox');
  if (!raiz) {
    return null;
  }
  return (raiz.classList.contains('dx-tagbox') ? TagBox.getInstance(raiz) : SelectBox.getInstance(raiz)) as Editor | null;
}

/** Lee una opción del editor (los tipos de SelectBox y TagBox no se unen bien en `option(nombre)`). */
function opcion(editor: Editor, nombre: string): unknown {
  return (editor as unknown as { option(nombre: string): unknown }).option(nombre);
}

function estadoDe(editor: Editor): EstadoCombo {
  let estado = estados.get(editor);
  if (!estado) {
    estado = { busqueda: '', lista: null, hoja: false, filtroPropio: false, reloj: 0 };
    estados.set(editor, estado);
    const reiniciar = (): void => {
      if (estado) {
        estado.busqueda = '';
      }
    };
    editor.on('input', (e: { event?: Event }) => {
      if (estado) {
        estado.busqueda = (e.event?.target as HTMLInputElement | undefined)?.value?.trim() ?? '';
      }
    });
    editor.on('valueChanged', reiniciar);
    editor.on('closed', () => alCerrar(editor));
  }
  return estado;
}

// ---------- C3: resaltado ----------

/** Envuelve en `<mark class="cc-coincidencia">` cada aparición de `busqueda` en los textos de `contenedor`. */
export function resaltar(contenedor: HTMLElement, busqueda: string): void {
  contenedor.querySelectorAll('mark.cc-coincidencia').forEach((marca) => {
    marca.replaceWith(document.createTextNode(marca.textContent ?? ''));
  });
  contenedor.normalize();
  const buscado = busqueda.trim().toLocaleLowerCase();
  if (!buscado) {
    return;
  }
  const recorrido = document.createTreeWalker(contenedor, NodeFilter.SHOW_TEXT);
  const nodos: Text[] = [];
  for (let nodo = recorrido.nextNode(); nodo; nodo = recorrido.nextNode()) {
    nodos.push(nodo as Text);
  }
  for (const nodo of nodos) {
    const texto = nodo.data;
    const minusculas = texto.toLocaleLowerCase();
    if (minusculas.length !== texto.length || !minusculas.includes(buscado)) {
      continue;
    }
    const fragmento = document.createDocumentFragment();
    let desde = 0;
    for (let i = minusculas.indexOf(buscado); i >= 0; i = minusculas.indexOf(buscado, i + buscado.length)) {
      if (i > desde) {
        fragmento.appendChild(document.createTextNode(texto.slice(desde, i)));
      }
      const marca = document.createElement('mark');
      marca.className = 'cc-coincidencia';
      marca.textContent = texto.slice(i, i + buscado.length);
      fragmento.appendChild(marca);
      desde = i + buscado.length;
    }
    if (desde < texto.length) {
      fragmento.appendChild(document.createTextNode(texto.slice(desde)));
    }
    nodo.replaceWith(fragmento);
  }
}

/** "Sin resultados para «…»." o "No hay opciones.". */
export function textoSinOpciones(busqueda: string): string {
  return busqueda ? $localize`Sin resultados para «${busqueda}:busqueda:».` : $localize`No hay opciones.`;
}

function actualizarLista(editor: Editor, contenido: HTMLElement): void {
  const { busqueda } = estadoDe(editor);
  contenido.querySelectorAll<HTMLElement>('.dx-list-item-content').forEach((item) => resaltar(item, busqueda));
  const vacio = contenido.querySelector<HTMLElement>('.dx-empty-message');
  if (vacio) {
    const texto = textoSinOpciones(busqueda);
    if (vacio.textContent !== texto) {
      vacio.textContent = texto;
    }
  }
}

function engancharLista(editor: Editor, contenido: HTMLElement): void {
  const estado = estadoDe(editor);
  const elementoLista = contenido.querySelector<HTMLElement>('.dx-list');
  const lista = elementoLista ? (List.getInstance(elementoLista) as List | undefined) ?? null : null;
  if (lista && estado.lista !== lista) {
    estado.lista = lista;
    lista.on('itemRendered', (e: { itemElement?: unknown }) => {
      const item = e.itemElement as HTMLElement | undefined;
      const texto = item?.querySelector?.<HTMLElement>('.dx-list-item-content');
      if (texto) {
        resaltar(texto, estadoDe(editor).busqueda);
      }
    });
    lista.on('contentReady', () => actualizarLista(editor, contenido));
  }
  actualizarLista(editor, contenido);
}

// ---------- C5: hoja inferior ----------

/** El nombre del campo, para el título de la hoja. */
export function etiquetaDe(editor: Editor): string {
  const raiz = editor.element() as unknown as HTMLElement;
  const propia = (opcion(editor, 'label') as string | undefined)?.trim();
  if (propia) {
    return propia;
  }
  const entrada = raiz.querySelector<HTMLInputElement>('input.dx-texteditor-input');
  const directa = entrada?.getAttribute('aria-label')?.trim() || raiz.getAttribute('aria-label')?.trim();
  if (directa) {
    return directa;
  }
  const ids = entrada?.getAttribute('aria-labelledby')?.split(/\s+/) ?? [];
  const porId = ids.map((id) => document.getElementById(id)?.textContent?.trim() ?? '').filter(Boolean).join(' ');
  if (porId) {
    return porId;
  }
  if (entrada?.id) {
    const rotulo = document.querySelector(`label[for="${CSS.escape(entrada.id)}"]`)?.textContent?.trim();
    if (rotulo) {
      return rotulo;
    }
  }
  const deFormulario = raiz.closest('.dx-field-item')?.querySelector('.dx-field-item-label-text')?.textContent?.replace(/:$/, '').trim();
  if (deFormulario) {
    return deFormulario;
  }
  // Celda de una grilla: el título de su columna.
  const celda = raiz.closest('td[aria-colindex]');
  const grilla = raiz.closest('.dx-datagrid');
  const columna = celda?.getAttribute('aria-colindex');
  const encabezado = columna && grilla?.querySelector(`.dx-header-row td[aria-colindex="${columna}"]`)?.textContent?.trim();
  return encabezado || $localize`Elegí una opción`;
}

function buscarEnHoja(editor: Editor, texto: string): void {
  const estado = estadoDe(editor);
  estado.busqueda = texto.trim();
  window.clearTimeout(estado.reloj);
  estado.reloj = window.setTimeout(() => {
    const fuente = editor.getDataSource();
    if (!fuente) {
      return;
    }
    fuente.searchExpr((opcion(editor, 'searchExpr') ?? opcion(editor, 'displayExpr')) as string);
    fuente.searchOperation((opcion(editor, 'searchMode') as string | undefined) ?? 'contains');
    fuente.searchValue(estado.busqueda || null);
    estado.filtroPropio = !!estado.busqueda;
    fuente.load();
  }, ESPERA_BUSQUEDA_MS);
}

function armarBusqueda(editor: Editor, contenido: HTMLElement, etiqueta: string, lista: List | null): HTMLInputElement {
  let caja = contenido.querySelector<HTMLElement>(':scope > .cc-combo-hoja-busqueda');
  if (!caja) {
    caja = document.createElement('div');
    caja.className = 'cc-combo-hoja-busqueda';
    const campo = document.createElement('input');
    campo.type = 'search';
    campo.className = 'cc-combo-hoja-campo';
    campo.autocomplete = 'off';
    campo.spellcheck = false;
    campo.addEventListener('input', () => buscarEnHoja(editor, campo.value));
    campo.addEventListener('keydown', (evento) => {
      if (evento.key === 'ArrowDown') {
        evento.preventDefault();
        estadoDe(editor).lista?.focus();
      }
    });
    caja.appendChild(campo);
    contenido.prepend(caja);
  }
  const campo = caja.querySelector('input') as HTMLInputElement;
  campo.value = '';
  campo.setAttribute('aria-label', $localize`Buscar en ${etiqueta}:campo:`);
  campo.placeholder = $localize`Buscar`;
  const idLista = (lista?.element() as unknown as HTMLElement | undefined)?.id;
  if (idLista) {
    campo.setAttribute('aria-controls', idLista);
  }
  return campo;
}

interface EventoPopup {
  component: Popup;
  element: unknown;
}

/**
 * `wrapperAttr` con o sin `cc-combo-hoja`. La clase va por la opción y no con `closest('.dx-overlay-wrapper')`: en
 * `onShowing` el contenido todavía no está dentro de su envoltorio (DevExtreme lo mueve después, en
 * `_moveToContainer`), así que `closest()` no lo encontraba, o encontraba el de otro overlay (el cajón, un popup).
 */
function wrapperAttrConHoja(popup: Popup, hoja: boolean): Record<string, string> {
  const atributos = { ...((popup.option('wrapperAttr') as Record<string, string> | undefined) ?? {}) };
  const clases = (atributos['class'] ?? '').split(/\s+/).filter((clase) => clase && clase !== 'cc-combo-hoja');
  if (hoja) {
    clases.push('cc-combo-hoja');
  }
  return { ...atributos, class: clases.join(' ') };
}

function aplicarHoja(editor: Editor, popup: Popup, contenido: HTMLElement): void {
  const estado = estadoDe(editor);
  const hoja = window.innerWidth < ANCHO_HOJA;
  const esTagBox = editor instanceof TagBox;
  if (!hoja && !estado.hoja) {
    return;
  }
  estado.hoja = hoja;
  contenido.querySelector(':scope > .cc-combo-hoja-busqueda')?.toggleAttribute('hidden', !hoja || !opcion(editor, 'searchEnabled'));
  estado.lista?.option('tabIndex', hoja ? 0 : null);
  popup.option({
    wrapperAttr: wrapperAttrConHoja(popup, hoja),
    shading: hoja,
    showTitle: hoja,
    title: hoja ? etiquetaDe(editor) : '',
    toolbarItems: hoja && esTagBox
      ? [{
        toolbar: 'bottom',
        location: 'after',
        widget: 'dxButton',
        options: {
          text: $localize`Listo`,
          type: 'default',
          stylingMode: 'contained',
          elementAttr: { class: 'cc-combo-hoja-listo' },
          onClick: () => editor.close(),
        },
      }]
      : [],
  });
}

function alMostrar(editor: Editor, contenido: HTMLElement): void {
  const estado = estadoDe(editor);
  if (!estado.hoja) {
    return;
  }
  if (opcion(editor, 'searchEnabled')) {
    const campo = armarBusqueda(editor, contenido, etiquetaDe(editor), estado.lista);
    campo.closest('.cc-combo-hoja-busqueda')?.removeAttribute('hidden');
    campo.focus();
  } else {
    estado.lista?.focus();
  }
}

function alCerrar(editor: Editor): void {
  const estado = estadoDe(editor);
  window.clearTimeout(estado.reloj);
  estado.busqueda = '';
  if (estado.filtroPropio) {
    estado.filtroPropio = false;
    const fuente = editor.getDataSource();
    fuente?.searchValue(null);
    fuente?.load();
  }
  if (estado.hoja) {
    // El foco vuelve al campo (si quedó en la hoja, ahora oculta, o en el body).
    const activo = document.activeElement;
    const raiz = editor.element() as unknown as HTMLElement;
    if (!activo || activo === document.body || !raiz.contains(activo) || activo.closest('.dx-overlay-wrapper')) {
      editor.focus();
    }
  }
}

function alMostrarPopup(e: EventoPopup): void {
  if (!enZona() || !(e.element instanceof HTMLElement)) {
    return;
  }
  const editor = instanciaDe(e.element);
  if (!editor) {
    return;
  }
  const contenido = e.component.content() as unknown as HTMLElement;
  engancharLista(editor, contenido);
  aplicarHoja(editor, e.component, contenido);
}

function alTerminarDeMostrar(e: EventoPopup): void {
  if (!enZona() || !(e.element instanceof HTMLElement)) {
    return;
  }
  const editor = instanciaDe(e.element);
  if (editor) {
    const contenido = e.component.content() as unknown as HTMLElement;
    engancharLista(editor, contenido);
    alMostrar(editor, contenido);
  }
}

/** Opciones del editor de la categoría en las grillas de conceptos (SPEC 13, C3): se puede buscar. */
export const EDITOR_CATEGORIA = Object.freeze({
  searchEnabled: true,
  searchExpr: 'etiqueta',
  searchMode: 'contains',
  searchTimeout: 0,
});

/**
 * `onEditorPreparing` de las grillas de conceptos (Revisión y panel de liquidación): el editor de la categoría ofrece
 * solo las asignables (el lookup de la columna conserva las 14 para mostrar). Con un concepto sin clasificar arranca
 * vacío, con "Elegí una categoría": SinClasificar no está en la lista, así que el select box mostraba el código crudo
 * ("SinClasificar"), no lo seleccionaba al editar y lo que se escribía se le sumaba (S13-D5).
 */
export function prepararEditorCategoria(
  e: { parentType?: string; dataField?: string; value?: unknown; editorOptions?: Record<string, unknown> },
): void {
  if (e.parentType !== 'dataRow' || e.dataField !== 'categoria' || !e.editorOptions) {
    return;
  }
  e.editorOptions.dataSource = CATEGORIAS_ASIGNABLES;
  if (e.value === 'SinClasificar') {
    e.editorOptions.value = null;
    e.editorOptions.placeholder = $localize`Elegí una categoría`;
  }
}

/**
 * Se llama una vez, al arrancar (`AppComponent`, junto a `configurarPopups()`). Suma `onShowing` y `onShown` por defecto a
 * los popups (las listas de los combos los usan; los demás popups los ignoran) y "No hay opciones." a los combos.
 */
export function configurarCombos(): void {
  if (configurado) {
    return;
  }
  configurado = true;
  Popup.defaultOptions({ options: { onShowing: alMostrarPopup, onShown: alTerminarDeMostrar } });
  SelectBox.defaultOptions({ options: { noDataText: $localize`No hay opciones.` } });
  TagBox.defaultOptions({ options: { noDataText: $localize`No hay opciones.` } });
  elegirTextoAlEnfocar();
}

/** El campo de un select box con búsqueda de la zona interna (el de solo lista es `readonly`). */
function esCampoBuscable(objetivo: EventTarget | null): objetivo is HTMLInputElement {
  return objetivo instanceof HTMLInputElement
    && objetivo.matches('.dx-selectbox:not(.dx-tagbox) input.dx-texteditor-input:not([readonly])')
    && enZona();
}

/**
 * C3: al enfocar un select box con búsqueda (el selector de cliente, el Cliente de `usuario-panel`, el "Para" del
 * anuncio), su texto queda elegido y lo que se escribe busca desde cero. Sin esto el clic dejaba el cursor en el medio
 * del valor y lo escrito se le sumaba ("Todos los clieclintes"), como en la categoría (S13-D5). Con el teclado se elige
 * enseguida; con el mouse, después de soltar el botón (Chrome deshace en el `mouseup` una selección hecha en el foco).
 * Un clic con el campo ya enfocado deja el cursor donde cae, para poder corregir lo escrito.
 */
function elegirTextoAlEnfocar(): void {
  let punteroAbajo = false;
  let pendiente: HTMLInputElement | null = null;
  document.addEventListener('pointerdown', () => {
    punteroAbajo = true;
    pendiente = null;
  }, true);
  document.addEventListener('pointerup', () => {
    punteroAbajo = false;
    const campo = pendiente;
    pendiente = null;
    if (campo) {
      requestAnimationFrame(() => {
        if (document.activeElement === campo) {
          campo.select();
        }
      });
    }
  }, true);
  document.addEventListener('focusin', (evento) => {
    if (!esCampoBuscable(evento.target)) {
      return;
    }
    if (punteroAbajo) {
      pendiente = evento.target;
    } else {
      evento.target.select();
    }
  }, true);
}

// ---------- C4: la cruz de los filtros del encabezado ----------

/**
 * Los botones de un select box de `.cc-encabezado-filtros` (SPEC 13, C4): una cruz que vuelve el filtro al valor de
 * `limpiarFiltros()` y el desplegable. La cruz se ve solo cuando el editor lleva `cc-filtro-con-valor` (el template lo
 * pone cuando el valor no es el de limpiar). Después de limpiar, el foco vuelve al campo.
 */
export function botonesFiltro(etiqueta: string, limpiar: () => void): unknown[] {
  return [
    {
      name: 'cc-limpiar',
      location: 'after',
      options: {
        // La misma cruz que la de limpiar una búsqueda (S13-D7).
        icon: 'close',
        stylingMode: 'text',
        elementAttr: { class: 'cc-filtro-limpiar', 'aria-label': $localize`Quitar el filtro ${etiqueta}:filtro:` },
        onClick: (e: { element: unknown }) => {
          const editor = instanciaDe(e.element as Element);
          limpiar();
          editor?.focus();
        },
      },
    },
    'dropDown',
  ];
}
