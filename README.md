# Plataforma de entradas marca blanca

Venta de entradas para productoras de fiestas y discotecas en Chile, con marca propia por
productora y cobro directo en su cuenta de Mercado Pago.

## Puesta en marcha

```bash
npm install
cp .env.example .env.local   # completar los valores; nunca subir este archivo
npm run dev
```

## Verificación

```bash
npm run lint
npm run typecheck
npm run test
npm run db:start && npm run db:test   # requiere Docker
```

Las decisiones del proyecto y sus reglas están en `CLAUDE.md`.
