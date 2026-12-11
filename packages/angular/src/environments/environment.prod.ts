export const environment = {
  production: true,
  // Vacío = mismo origen: la API publicada sirve este build desde su wwwroot y las llamadas van a /api/... (SPEC 08, D1).
  // Así la cookie AuthToken no es de terceros y funciona también en Safari y Firefox.
  apiUrl: '',
  // Measurement ID de Google Analytics 4 ('G-XXXXXXXXXX'). Vacío = analítica desactivada aunque se acepten las cookies.
  gaMeasurementId: '',
};
