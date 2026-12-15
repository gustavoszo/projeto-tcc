export const environment = {
  production: false,
  // Mesma origem: o `ng serve` repassa /api para a API via proxy (ver proxy.conf.json),
  // o que evita problemas de CORS e de HTTP x HTTPS ao usar a API na AWS.
  apiUrl: '/api/v1',
};
