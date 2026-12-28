'use client';

import Link from 'next/link';
import { Check, Smartphone, Users, Building2, Store, CreditCard } from 'lucide-react';
import { INCLUYE_TODOS, PLAY_STORE, celulares, periodo, soles, usePlanes } from '@/lib/planes';

const icono = (n: number) => (n <= 1 ? Smartphone : n <= 3 ? Users : n <= 5 ? Building2 : Store);

export function Pricing() {
  const { planes } = usePlanes();

  return (
    <section id="pricing" className="py-20 bg-slate-50">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold mb-3">Planes simples, sin sorpresas</h2>
          <p className="text-slate-600">Empieza con 7 días gratis. Pagas solo cuando decides seguir. Sin cobros automáticos.</p>
        </div>

        <div className={`grid gap-6 mb-10 md:grid-cols-2 ${planes.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
          {planes.map((plan) => {
            const Icon = icono(plan.dispositivos);
            return (
              <div key={plan.id}
                className={`relative rounded-2xl p-6 border-2 bg-white flex flex-col ${plan.destacado ? 'border-emerald-600 shadow-lg' : 'border-slate-200'}`}>
                {plan.destacado && (
                  <span className="absolute -top-3 left-6 bg-emerald-600 text-white text-xs font-bold px-3 py-1 rounded-full">Más elegido</span>
                )}
                <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center mb-4">
                  <Icon className="w-6 h-6 text-slate-700" />
                </div>
                <h3 className="text-lg font-bold">{plan.nombre}</h3>
                <p className="text-xs text-slate-500 mb-4">
                  {celulares(plan.dispositivos)}{plan.minutos_voz_mes ? ` · ${plan.minutos_voz_mes} min de voz al mes` : ''}
                </p>
                <div className="mb-2">
                  <span className="text-3xl font-extrabold">{soles(plan.precio_cents)}</span>
                  <span className="text-slate-600 text-sm">{periodo(plan.duracion_dias)}</span>
                </div>
                {plan.descripcion && <p className="text-sm text-slate-600 mb-4">{plan.descripcion}</p>}
                <ul className="space-y-2 mb-6 mt-2 flex-1">
                  {INCLUYE_TODOS.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm text-slate-600">
                      <Check className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />{f}
                    </li>
                  ))}
                </ul>
                <a href={PLAY_STORE} target="_blank" rel="noopener noreferrer"
                  className={`w-full py-2.5 rounded-lg font-bold text-sm text-center ${plan.destacado ? 'bg-[#2C4257] text-white hover:bg-opacity-90' : 'border border-slate-300 text-slate-900 hover:border-[#2C4257]'}`}>
                  Probar gratis 7 días
                </a>
              </div>
            );
          })}
        </div>

        <div className="max-w-2xl mx-auto rounded-2xl bg-white border border-slate-200 p-6 flex flex-col sm:flex-row items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-emerald-50 flex items-center justify-center flex-shrink-0">
            <CreditCard className="w-6 h-6 text-emerald-700" />
          </div>
          <div className="flex-1 text-center sm:text-left">
            <p className="font-bold">¿Ya usas CaseritoAI?</p>
            <p className="text-sm text-slate-600">Paga o renueva tu plan en línea con tarjeta. Se activa al instante.</p>
          </div>
          <Link href="/pagar" className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-lg font-bold text-sm whitespace-nowrap">
            Pagar mi plan
          </Link>
        </div>
      </div>
    </section>
  );
}
