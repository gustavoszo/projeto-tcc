export const environment = {
  production: true,
  // Mesma origem: em produção o /api é repassado para a API pelo Vercel (vercel.json)
  // ou pelo nginx (nginx.conf, no Docker) — sem CORS e sem chamada HTTP direta de página HTTPS.
  apiUrl: '/api/v1',
};
