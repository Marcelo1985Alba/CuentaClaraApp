# Product

<!-- impeccable:product-schema 1 -->

## Platform

web, instalable como PWA (SPEC 11): abre sin conexión, avisa las versiones nuevas y recibe notificaciones push

## Users

Personal de administración interna de una pyme argentina, como tesorería o contaduría, que concilia los bancos y las procesadoras de pago de su propia empresa. Usan la app en escritorio, durante la jornada, con extractos y liquidaciones a mano. Su trabajo es dejar cada movimiento contabilizado y cuadrado.

## Product Purpose

CuentaClara es una plataforma web de conciliación bancaria para empresas. Cruza los extractos bancarios y las liquidaciones de las procesadoras de pago (Mercado Pago, Payway y Getnet) con los registros contables.

El éxito se mide así:
- cada acreditación queda explicada;
- cada gasto (arancel, costo financiero, cargos) y cada impuesto (IVA, retenciones, percepciones, débitos y créditos) queda clasificado con su cuenta contable;
- se exporta a Excel sin retipear nada.

## Positioning

Lee la liquidación tal como la entrega la procesadora (PDF o planilla) y la devuelve clasificada concepto por concepto, con control de cuadre entre el bruto, las deducciones y el neto.

## Operating Context

- Archivos de entrada: liquidaciones en PDF, `.xlsx` y `.csv`.
- Archivo de salida: Excel con las hojas "Movimientos" y "Resumen" para el contador.
- Flujo: elegir la procesadora, subir el archivo, revisar y corregir los conceptos sin clasificar, guardar en el historial y descargar el Excel.
- Plan de cuentas editable solo por administradores.
- Idiomas de la UI: español (fuente), inglés y portugués de Brasil. El Excel y los mensajes de la API van siempre en español.

## Capabilities and Constraints

- Frontend Angular 17 + DevExtreme 24.2 (tema Fluent personalizado). Backend ASP.NET Core 9 + SQL Server.
- Roles: `Admin` edita el plan de cuentas y borra liquidaciones. Cualquier usuario con sesión importa, revisa y descarga.
- Terminología contable argentina: IVA crédito fiscal, retención y percepción de IVA e IIBB, impuesto a los débitos y créditos (Ley 25.413), SIRTAC, aranceles y costo financiero.
- Sin liquidaciones reales todavía: los formatos se basan en documentación pública (ver `docs/liquidaciones/formatos.md`).
- Sin decidir: multiempresa, conciliación automática contra extractos y otras procesadoras.

## Brand Commitments

- Nombre: CuentaClara. Logotipo tipográfico y tagline "Conciliación bancaria para empresas".
- Voz: profesional y clara, con voseo rioplatense en los textos en español ("Elegí", "Revisá"), sin jerga innecesaria y con términos contables correctos.
- Identidad visual existente: paleta esmeralda + azul marino, Plus Jakarta Sans e Inter, y tokens de movimiento propios (SPEC 02).

## Evidence on Hand

- Capturas de la app en `docs/images/`.
- No hay testimonios, clientes, métricas ni muestras reales de liquidaciones. No se deben inventar.

## Product Principles

- Que cuadre: todo número que se muestra puede explicarse y sumarse hasta el neto.
- Nada se clasifica en silencio: lo que no se reconoce queda a la vista para corregirlo.
- Rapidez de oficina: menos clics y nada de retipear para quien concilia todos los días.
- Datos financieros con cuidado: sin exponer archivos ni datos sensibles fuera de la sesión.

## Accessibility & Inclusion

Compromiso WCAG 2.1 AA: contraste, foco visible, uso completo con teclado, lectores de pantalla y respeto de `prefers-reduced-motion`.
