'use client';

/**
 * Planes de CaseritoAI desde la base de datos (API pública /suscripcion/planes).
 * Los precios y nombres los cambia el superadmin en la app; la web los muestra
 * tal cual. Si la API no responde, se muestran los de respaldo de abajo.
 */
import { useEffect, useState } from 'react';

export const API = (process.env.NEXT_PUBLIC_API_URL || 'https://caseritoai.hameraidata.com').replace(/\/$/, '');
export const WHATSAPP = '51975682160';
export const PLAY_STORE = 'https://play.google.com/store/apps/details?id=com.caseritoai.app';

export type PlanWeb = {
  id: string;
  nombre: string;
  descripcion?: string | null;
  dispositivos: number;
  precio_cents: number;
  minutos_voz_mes?: number;
  duracion_dias: number;
  destacado?: boolean;
};

const RESPALDO: PlanWeb[] = [
  { id: 'r1', nombre: 'Bodega Familiar', dispositivos: 1, precio_cents: 4990, minutos_voz_mes: 600, duracion_dias: 30, destacado: true },
  { id: 'r3', nombre: 'Local (3 dispositivos)', dispositivos: 3, precio_cents: 9190, duracion_dias: 30 },
  { id: 'r5', nombre: 'Local (5 dispositivos)', dispositivos: 5, precio_cents: 13390, duracion_dias: 30 },
  { id: 'r10', nombre: 'Empresa', dispositivos: 10, precio_cents: 23390, duracion_dias: 30 },
];

/** Lo que incluyen todos los planes (no está en la BD: es igual para todos). */
export const INCLUYE_TODOS = [
  'Ventas, clientes y fiados ilimitados',
  'Proveedores, compras e inventario',
  'Registro por voz con IA',
  'Reportes PDF y Excel',
];

export const soles = (cents: number) => `S/${(cents / 100).toFixed(2)}`;
export const periodo = (dias: number) => (dias === 30 ? '/mes' : ` / ${dias} días`);
export const celulares = (n: number) => `${n} ${n === 1 ? 'celular' : 'celulares'}`;

export function usePlanes() {
  const [planes, setPlanes] = useState<PlanWeb[]>(RESPALDO);
  const [desdeBD, setDesdeBD] = useState(false);
  useEffect(() => {
    let vivo = true;
    fetch(`${API}/api/v1/suscripcion/planes`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (vivo && d?.planes?.length) {
          setPlanes(d.planes as PlanWeb[]);
          setDesdeBD(true);
        }
      })
      .catch(() => {});
    return () => { vivo = false; };
  }, []);
  return { planes, desdeBD };
}
