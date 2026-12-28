'use client';

/**
 * Pago del plan de CaseritoAI — https://caserito.hameraidata.com/pagar?t=<token>
 *
 * Por qué aquí y no en la app: la política de pagos de Google Play no permite
 * cobrar dentro de la app con otro medio de pago. El enlace llega por correo o
 * WhatsApp; el token es la única credencial y solo permite pagar el plan de ESE
 * negocio.
 *
 * Seguridad: esta página es estática (GitHub Pages). No tiene claves secretas ni
 * base de datos. El monto lo calcula el servidor (API en AWS Lambda) a partir del
 * plan; aquí solo se elige el plan. La tarjeta la escribe el cliente en el
 * formulario oficial de Culqi (con 3D Secure): nunca pasa por nuestros servidores.
 */
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';

const API = (process.env.NEXT_PUBLIC_API_URL || 'https://caseritoai.hameraidata.com').replace(/\/$/, '');
const WHATSAPP = '51975682160';

type Plan = {
  id: string;
  nombre: string;
  descripcion?: string | null;
  dispositivos: number;
  precio_cents: number;
  precio_soles: number;
  minutos_voz_mes?: number;
  duracion_dias: number;
  destacado?: boolean;
  culqi_public_key: string;
};

type Enlace = {
  negocio: string;
  email: string | null;
  estado: string | null;
  plan_actual: string | null;
  vence: string | null;
  enlace_expira: string;
  plan_sugerido_id: string | null;
  planes: Plan[];
};

type Auth3DS = { eci: string; xid?: string; cavv: string; protocolVersion: string; directoryServerTransactionId?: string };

type Fase =
  | { tipo: 'cargando' }
  | { tipo: 'error'; mensaje: string }
  | { tipo: 'elegir' }
  | { tipo: 'procesando'; mensaje: string }
  | { tipo: 'exito'; mensaje: string; vence: string | null };

const w = () => window as any;

function cargarScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`No se pudo cargar ${src}`));
    document.head.appendChild(s);
  });
}

const soles = (cents: number) => `S/${(cents / 100).toFixed(2)}`;
const fechaLarga = (iso: string | null) =>
  iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

function PagoContenido() {
  const token = useSearchParams().get('t') || '';
  const [datos, setDatos] = useState<Enlace | null>(null);
  const [planId, setPlanId] = useState<string>('');
  const [fase, setFase] = useState<Fase>({ tipo: 'cargando' });
  const [aviso, setAviso] = useState<string>('');
  const tokenCulqi = useRef<{ id: string; device: string | null } | null>(null);
  const huella = useRef<Promise<string | null>>(Promise.resolve(null));

  useEffect(() => {
    if (!token) {
      setFase({ tipo: 'error', mensaje: 'Falta el código del enlace. Abre el enlace completo que te enviamos.' });
      return;
    }
    fetch(`${API}/api/v1/pagos/enlace/${encodeURIComponent(token)}`)
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.detail || 'No se pudo abrir el enlace de pago.');
        return j as Enlace;
      })
      .then((d) => {
        setDatos(d);
        const sugerido = d.planes.find((p) => p.id === d.plan_sugerido_id) || d.planes.find((p) => p.destacado) || d.planes[0];
        setPlanId(sugerido?.id || '');
        setFase({ tipo: 'elegir' });
      })
      .catch((e: Error) => setFase({ tipo: 'error', mensaje: e.message }));
  }, [token]);

  const plan = datos?.planes.find((p) => p.id === planId) || null;

  // Paso 2 (y 3 con 3DS): el servidor cobra con el token de Culqi.
  const cobrar = useCallback(async (auth3ds?: Auth3DS) => {
    const t = tokenCulqi.current;
    if (!t || !plan) return;
    setFase({ tipo: 'procesando', mensaje: 'Procesando tu pago…' });
    try {
      const r = await fetch(`${API}/api/v1/pagos/enlace/${encodeURIComponent(token)}/cobrar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan_id: plan.id, culqi_token: t.id, device_finger_print_id: t.device || undefined,
          authentication_3DS: auth3ds,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.detail || 'No se pudo procesar el pago. Intenta de nuevo.');
      if (j.requiere_3ds && !auth3ds) {
        setFase({ tipo: 'procesando', mensaje: 'Tu banco necesita confirmar que eres tú…' });
        iniciar3DS(t.id);
      } else if (j.requiere_3ds) {
        throw new Error('Tu banco no confirmó la operación. Intenta de nuevo o usa otra tarjeta.');
      } else {
        setFase({ tipo: 'exito', mensaje: j.mensaje || 'Pago exitoso', vence: j.vencimiento || null });
      }
    } catch (e) {
      tokenCulqi.current = null;
      setAviso(e instanceof Error ? e.message : 'No se pudo procesar el pago.');
      setFase({ tipo: 'elegir' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, token]);

  const iniciar3DS = (idToken: string) => {
    if (!plan) return;
    try {
      const C3 = w().Culqi3DS;
      C3.reset();
      C3.settings = {
        charge: { totalAmount: plan.precio_cents, returnUrl: window.location.origin, currency: 'PEN' },
        card: { email: '' },
      };
      C3.options = {
        showModal: true, showLoading: true, showIcon: true,
        closeModalAction: () => { setAviso('La validación del banco fue cancelada.'); tokenCulqi.current = null; setFase({ tipo: 'elegir' }); },
        style: { btnColor: '#2C4257', btnTextColor: '#FFFFFF' },
      };
      C3.initAuthentication(idToken);
    } catch {
      setAviso('No se pudo iniciar la validación del banco.');
      setFase({ tipo: 'elegir' });
    }
  };

  // Respuesta de Culqi3DS (llega como mensaje del mismo origen).
  useEffect(() => {
    const oir = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      let r = event.data;
      if (typeof r === 'string') { try { r = JSON.parse(r); } catch { return; } }
      if (!r || typeof r !== 'object') return;
      if (r.parameters3DS) cobrar(r.parameters3DS as Auth3DS);
      else if (r.error) { setAviso(String(r.error)); tokenCulqi.current = null; setFase({ tipo: 'elegir' }); }
    };
    window.addEventListener('message', oir, false);
    return () => window.removeEventListener('message', oir, false);
  }, [cobrar]);

  // Paso 1: formulario oficial de Culqi → token de un solo uso.
  const abrirCulqi = async () => {
    if (!plan || !datos) return;
    setAviso('');
    if (!plan.culqi_public_key) {
      setAviso('Los pagos en línea no están disponibles en este momento. Escríbenos por WhatsApp.');
      return;
    }
    setFase({ tipo: 'procesando', mensaje: 'Abriendo el formulario seguro de Culqi…' });
    try {
      await Promise.all([cargarScript('https://js.culqi.com/checkout-js'), cargarScript('https://3ds.culqi.com')]);
    } catch {
      setAviso('No se pudo cargar la plataforma de pago. Revisa tu conexión e intenta de nuevo.');
      setFase({ tipo: 'elegir' });
      return;
    }
    try {
      w().Culqi3DS.publicKey = plan.culqi_public_key;
      huella.current = w().Culqi3DS.generateDevice().catch(() => null);
    } catch { huella.current = Promise.resolve(null); }

    try {
      const config = {
        settings: { title: `CaseritoAI — ${plan.nombre}`, currency: 'PEN', amount: plan.precio_cents },
        client: {},
        options: {
          lang: 'es', installments: false, modal: true,
          paymentMethods: { tarjeta: true, yape: false, billetera: false, bancaMovil: false, agente: false, cuotealo: false },
        },
        appearance: {
          theme: 'default', hiddenCulqiLogo: false, menuType: 'select',
          buttonCardPayText: `Pagar ${soles(plan.precio_cents)}`,
          defaultStyle: {
            bannerColor: '#2C4257', buttonBackground: '#2C4257', menuColor: '#2C4257',
            linksColor: '#2C4257', buttonTextColor: '#FFFFFF', priceColor: '#2C4257',
          },
        },
      };
      const culqi = new (w().CulqiCheckout)(plan.culqi_public_key, config);
      culqi.culqi = () => {
        if (culqi.token) {
          const id = culqi.token.id as string;
          try { culqi.close(); } catch { /* ya cerrado */ }
          huella.current.then((device) => {
            if (tokenCulqi.current) return;
            tokenCulqi.current = { id, device };
            cobrar();
          });
        } else if (culqi.error) {
          const err = culqi.error || {};
          setAviso(err.user_message || err.merchant_message || 'No se pudo procesar el pago.');
          setFase({ tipo: 'elegir' });
        }
      };
      setFase({ tipo: 'elegir' });
      culqi.open();
    } catch (e) {
      setAviso('No se pudo abrir la plataforma de pago: ' + (e instanceof Error ? e.message : String(e)));
      setFase({ tipo: 'elegir' });
    }
  };

  const whatsappAyuda = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(
    `Hola, necesito ayuda con el pago de mi plan de CaseritoAI${datos ? ` (${datos.negocio})` : ''}.`)}`;

  if (fase.tipo === 'cargando') {
    return <Centro><p className="text-slate-600">Cargando tu enlace de pago…</p></Centro>;
  }
  if (fase.tipo === 'error') {
    return (
      <Centro>
        <div className="text-5xl mb-4">🔗</div>
        <h1 className="text-2xl font-bold mb-3">No se pudo abrir el enlace</h1>
        <p className="text-slate-600 mb-8">{fase.mensaje}</p>
        <a href={whatsappAyuda} className="inline-block bg-[#2C4257] text-white px-6 py-3 rounded-lg font-bold">
          Pedir un enlace nuevo por WhatsApp
        </a>
      </Centro>
    );
  }
  if (fase.tipo === 'exito') {
    return (
      <Centro>
        <div className="text-5xl mb-4">✅</div>
        <h1 className="text-2xl font-bold mb-3">¡Pago exitoso!</h1>
        <p className="text-slate-700 mb-2">{fase.mensaje}</p>
        {fase.vence && <p className="text-slate-600 mb-6">Válido hasta el {fechaLarga(fase.vence)}.</p>}
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 text-sm text-slate-700">
          Vuelve a la app CaseritoAI. Si no ves tu plan activo, entra a <strong>Suscripción</strong> y toca
          <strong> «Actualizar estado»</strong>.
        </div>
      </Centro>
    );
  }

  const procesando = fase.tipo === 'procesando';
  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      <div className="mb-8">
        <p className="text-sm text-slate-500">Pago del plan de</p>
        <h1 className="text-2xl font-bold">{datos?.negocio}</h1>
        <p className="text-sm text-slate-600 mt-1">
          {datos?.estado === 'ACTIVA' && datos.plan_actual
            ? `Plan actual: ${datos.plan_actual}${datos.vence ? ` · vence el ${fechaLarga(datos.vence)}` : ''}. Si pagas ahora, los días se suman.`
            : datos?.estado === 'TRIAL' ? 'Estás en la prueba gratuita.' : 'Tu plan no está activo.'}
        </p>
        {datos?.email && <p className="text-xs text-slate-500 mt-1">Comprobante a: {datos.email}</p>}
      </div>

      <h2 className="font-bold mb-3">Elige tu plan</h2>
      <div className="grid sm:grid-cols-2 gap-3 mb-6">
        {datos?.planes.map((p) => {
          const sel = p.id === planId;
          return (
            <button key={p.id} type="button" disabled={procesando} onClick={() => setPlanId(p.id)}
              className={`text-left rounded-xl border-2 p-4 transition-all ${sel ? 'border-[#2C4257] bg-blue-50' : 'border-slate-200 bg-white hover:border-slate-400'}`}>
              <div className="flex justify-between items-start gap-2">
                <span className="font-bold">{p.nombre}</span>
                {sel && <span className="text-[#2C4257] text-sm font-bold">✓</span>}
              </div>
              <p className="text-xs text-slate-500">
                {p.dispositivos} {p.dispositivos === 1 ? 'celular' : 'celulares'}
                {p.minutos_voz_mes ? ` · ${p.minutos_voz_mes} min de voz/mes` : ''}
              </p>
              <p className="mt-2">
                <span className="text-2xl font-extrabold">{soles(p.precio_cents)}</span>
                <span className="text-sm text-slate-500">{p.duracion_dias === 30 ? '/mes' : ` / ${p.duracion_dias} días`}</span>
              </p>
            </button>
          );
        })}
      </div>

      {aviso && <div className="mb-4 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">{aviso}</div>}

      <button type="button" onClick={abrirCulqi} disabled={!plan || procesando}
        className="w-full bg-[#2C4257] text-white py-4 rounded-xl font-bold text-lg disabled:opacity-60">
        {procesando ? fase.mensaje : plan ? `Pagar ${soles(plan.precio_cents)} con tarjeta` : 'Elige un plan'}
      </button>
      <p className="text-xs text-slate-500 text-center mt-3">
        🔒 Pago seguro con Culqi. Tus datos de tarjeta no pasan por CaseritoAI. Tu plan se activa al instante.
      </p>
      {datos && (
        <p className="text-xs text-slate-400 text-center mt-1">Este enlace vence el {fechaLarga(datos.enlace_expira)} y sirve para un solo pago.</p>
      )}

      <div className="mt-10 text-center text-sm text-slate-600">
        ¿Dudas o prefieres pagar con Yape? <a href={whatsappAyuda} className="text-emerald-700 font-semibold underline">Escríbenos por WhatsApp</a>
      </div>
      <div className="mt-6 flex flex-wrap justify-center gap-4 text-xs text-slate-500">
        <a href="/terminos">Términos</a><a href="/reembolsos">Reembolsos</a><a href="/privacidad">Privacidad</a><a href="/reclamaciones">Libro de reclamaciones</a>
      </div>
    </div>
  );
}

function Centro({ children }: { children: React.ReactNode }) {
  return <div className="min-h-[70vh] flex items-center justify-center px-4"><div className="max-w-md w-full text-center">{children}</div></div>;
}

export default function PagarPage() {
  return (
    <div className="min-h-screen bg-[#FAFAF9] text-slate-900">
      <header className="bg-[#2C4257] text-white">
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center gap-3">
          <img src="/logo-sm.png" alt="" className="w-8 h-8 rounded" />
          <span className="font-bold">CaseritoAI</span>
          <span className="ml-auto text-xs text-slate-300">Pago seguro</span>
        </div>
      </header>
      <Suspense fallback={<Centro><p className="text-slate-600">Cargando…</p></Centro>}>
        <PagoContenido />
      </Suspense>
    </div>
  );
}
