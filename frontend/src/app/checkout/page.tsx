'use client';

/**
 * Empezar con CaseritoAI: prueba gratis en la app y, cuando decidas seguir, pagas
 * tu plan en línea (página /pagar). Los planes vienen de la base de datos.
 */
import Link from 'next/link';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { Pricing } from '@/components/sections/Pricing';
import { PLAY_STORE } from '@/lib/planes';

const PASOS = [
  { n: '1', t: 'Descarga la app', d: 'Instala CaseritoAI desde Play Store y crea tu cuenta con tu correo.' },
  { n: '2', t: 'Úsala gratis 7 días', d: 'Registra ventas, fiados y compras. Sin tarjeta y sin compromiso.' },
  { n: '3', t: 'Paga tu plan en línea', d: 'Cuando quieras seguir, pagas aquí en la web con tarjeta. Se activa al instante.' },
];

export default function CheckoutPage() {
  return (
    <main className="min-h-screen bg-slate-50">
      <Navbar />
      <section className="pt-28 pb-10 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="text-3xl sm:text-4xl font-bold mb-3">Empieza en 3 pasos</h1>
          <p className="text-slate-600 mb-10">Sin tarjeta para probar. Sin cobros automáticos.</p>
          <div className="grid sm:grid-cols-3 gap-4 text-left">
            {PASOS.map((p) => (
              <div key={p.n} className="bg-white rounded-2xl border border-slate-200 p-5">
                <div className="w-9 h-9 rounded-full bg-[#2C4257] text-white font-bold flex items-center justify-center mb-3">{p.n}</div>
                <p className="font-bold mb-1">{p.t}</p>
                <p className="text-sm text-slate-600">{p.d}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
            <a href={PLAY_STORE} target="_blank" rel="noopener noreferrer"
              className="bg-[#2C4257] text-white px-6 py-3 rounded-lg font-bold">Descargar en Play Store</a>
            <Link href="/pagar" className="bg-white border border-slate-300 px-6 py-3 rounded-lg font-bold">Ya tengo cuenta: pagar mi plan</Link>
          </div>
        </div>
      </section>
      <Pricing />
      <Footer />
    </main>
  );
}
