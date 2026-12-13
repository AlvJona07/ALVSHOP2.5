# ALVSHOP2.5

Plataforma e-commerce digital full-stack (**Next.js 15 App Router + TypeScript + Tailwind CSS v4 + Supabase + Upstash Redis + Bot Verificador Binance Pay + OCR + Integraciones RecargasAmérica / Hexz Recargas / Rels Store**).

## Desarrollo Local

```bash
npm install
npm run dev
```

Abre `http://localhost:3000`. Copia `.env.example` a `.env.local` y completa tus credenciales (nunca subas `.env.local` a GitHub).

## Despliegue en Vercel

1. Importa el repositorio `AlvJona07/ALVSHOP2.5` en Vercel (Node.js 22 recomendado).
2. Configura las variables de entorno listadas en `.env.example` dentro de **Project Settings → Environment Variables**.
3. Para el Bot Verificador de Binance Pay en Vercel, configura `STATIC_PROXY_URL` (Fixie / QuotaGuard) y agrega esa IP fija a la lista blanca de Binance.
4. Despliega con `npm run build` (ya verificado para producción).
