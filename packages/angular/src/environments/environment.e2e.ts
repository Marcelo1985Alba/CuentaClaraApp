// Solo para los tests e2e (configuración "e2e" de angular.json): igual que desarrollo,
// con un Measurement ID ficticio para probar la carga de gtag.js (que Playwright stubea).
export const environment = {
  production: false,
  apiUrl: 'https://localhost:7062',
  gaMeasurementId: 'G-TEST000000',
};
