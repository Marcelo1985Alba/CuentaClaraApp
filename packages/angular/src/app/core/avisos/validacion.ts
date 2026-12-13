/**
 * Validación de campos de la zona interna (SPEC 13, M4).
 *
 * DevExtreme muestra el error en un overlay (`.dx-invalid-message`) con posición absoluta: flota sobre el campo de
 * abajo y no entra en el flujo, y el editor es la caja con borde, así que no se puede poner adentro. Por eso (es la
 * mitigación prevista en "Riesgos" del spec):
 *
 * - en la zona interna el overlay queda oculto (theme/styles/_mensajes.scss), salvo en las celdas de las grillas, que
 *   no tienen lugar debajo y conservan el globo;
 * - `configurarValidacion()` observa los editores y escribe el mismo texto en un `<p class="cc-campo-error">`
 *   propio, justo después del editor: el campo crece y empuja lo de abajo. Se ve mientras el campo es inválido, con o
 *   sin el foco. DevExtreme renderiza el texto del overlay también en el modo `auto`, así que no hace falta cambiar
 *   `validationMessageMode` (y el login, fuera de la zona, no se toca).
 * - El `aria-describedby` del campo sigue apuntando al mensaje de DevExtreme (oculto, pero válido como descripción);
 *   el `<p>` es el texto visible.
 */
const CLASE_ERROR = 'cc-campo-error';

const SELECTOR_EDITOR = '.dx-texteditor, .dx-tagbox, .dx-selectbox, .dx-checkbox, .dx-radiogroup, .dx-switch';

/** Editores que no llevan el texto debajo: las celdas de las grillas (globo) y lo que pida quedar afuera. */
const SELECTOR_SIN_TEXTO = '.dx-datagrid, .dx-treelist, [data-cc-sin-error-debajo]';

let observador: MutationObserver | null = null;

let siguienteId = 0;

function enZona(): boolean {
  return document.documentElement.getAttribute('data-zona') === 'app';
}

/** El editor más externo que contiene al nodo (un tag box tiene un text editor adentro: vale el de afuera). */
function editorDe(nodo: Node | null): HTMLElement | null {
  let elemento = nodo instanceof Element ? nodo : nodo?.parentElement ?? null;
  let editor: HTMLElement | null = null;
  while (elemento) {
    const encontrado: HTMLElement | null = elemento.closest(SELECTOR_EDITOR);
    if (!encontrado) {
      break;
    }
    editor = encontrado;
    elemento = encontrado.parentElement;
  }
  return editor;
}

function textoDelError(editor: HTMLElement): string {
  const contenido = editor.querySelector('.dx-invalid-message .dx-overlay-content');
  return contenido?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

function parrafoDe(editor: HTMLElement): HTMLElement | null {
  const siguiente = editor.nextElementSibling;
  return siguiente instanceof HTMLElement && siguiente.classList.contains(CLASE_ERROR) ? siguiente : null;
}

/** Pone, cambia o quita el texto de error debajo de un editor. */
function sincronizar(editor: HTMLElement): void {
  const actual = parrafoDe(editor);
  const invalido = editor.isConnected && enZona() && !editor.closest(SELECTOR_SIN_TEXTO)
    && editor.classList.contains('dx-invalid');
  const texto = invalido ? textoDelError(editor) : '';
  if (!texto) {
    actual?.remove();
    return;
  }
  if (actual) {
    if (actual.textContent !== texto) {
      actual.textContent = texto;
    }
    return;
  }
  const parrafo = document.createElement('p');
  parrafo.className = CLASE_ERROR;
  parrafo.id = `cc-campo-error-${++siguienteId}`;
  parrafo.textContent = texto;
  editor.insertAdjacentElement('afterend', parrafo);
}

function alCambiar(registros: MutationRecord[]): void {
  const editores = new Set<HTMLElement>();
  for (const registro of registros) {
    // Un editor que se va (un panel que se cierra) se lleva su texto: el <p> queda huérfano y se quita.
    registro.removedNodes.forEach((nodo) => {
      if (nodo instanceof HTMLElement && nodo.matches(SELECTOR_EDITOR)) {
        const siguiente = registro.nextSibling;
        if (siguiente instanceof HTMLElement && siguiente.classList.contains(CLASE_ERROR)) {
          siguiente.remove();
        }
      }
    });
    const objetivo = registro.target;
    if (objetivo instanceof HTMLElement && objetivo.classList.contains(CLASE_ERROR)) {
      continue;
    }
    if (registro.type === 'attributes' && !(objetivo instanceof HTMLElement && objetivo.matches(SELECTOR_EDITOR))) {
      continue;
    }
    const editor = editorDe(objetivo);
    if (editor) {
      editores.add(editor);
    }
  }
  editores.forEach(sincronizar);
}

/**
 * Se llama una vez, al arrancar (junto a `configurarPopups()`). Observa el `class` de los editores (DevExtreme pone
 * `dx-invalid`) y el texto de sus mensajes, y mantiene el `<p class="cc-campo-error">` de cada uno. Fuera de la zona
 * interna no escribe nada.
 */
export function configurarValidacion(): void {
  if (observador || typeof MutationObserver === 'undefined' || typeof document === 'undefined') {
    return;
  }
  observador = new MutationObserver(alCambiar);
  observador.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['class'],
  });
}

/** Lo mínimo de un resultado de `validationEngine.validateGroup()` / `dxForm.validate()` que hace falta. */
interface ResultadoValidacion {
  isValid?: boolean;
  brokenRules?: readonly unknown[];
}

type ReglaRota = { validator?: { focus?: () => void } } | null | undefined;

/**
 * Al guardar con errores, el foco va al primer campo inválido (SPEC 13, M4). Las reglas rotas vienen en el orden
 * de los validadores, que es el del formulario. Devuelve si el resultado era válido.
 */
export function enfocarPrimerInvalido(resultado: ResultadoValidacion | null | undefined): boolean {
  if (!resultado || resultado.isValid !== false) {
    return true;
  }
  const reglas = (resultado.brokenRules ?? []) as readonly ReglaRota[];
  reglas.find((regla) => regla?.validator)?.validator?.focus?.();
  return false;
}
