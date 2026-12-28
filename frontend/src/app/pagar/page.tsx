'use client';

/**
 * Pago del plan de CaseritoAI — https://caserito.hameraidata.com/pagar
 *
 * Por qué en la web y no en la app: la política de pagos de Google Play no permite
 * cobrar dentro de la app con otro medio de pago.
 *
 * Dos entradas:
 *  - /pagar               → el administrador escribe su correo y le llega su enlace personal.
 *  - /pagar?t=<token>     → enlace personal (correo, WhatsApp del soporte o avisos de
 *                           vencimiento): elige plan → paga con Culqi → listo.
 *
 * Seguridad: página estática (GitHub Pages) sin claves secretas ni base de datos. El
 * monto lo calcula el servidor (API en AWS Lambda) según el plan. La tarjeta se escribe
 * en el formulario oficial de Culqi (con 3D Secure) y nunca pasa por CaseritoAI.
 */
import { FormEvent, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { API, WHATSAPP, celulares, periodo, soles, usePlanes } from '@/lib/planes';

type Plan = {
  id: string; nombre: string; descripcion?: string | null; dispositivos: number; precio_cents: number;
  minutos_voz_mes?: number; duracion_dias: number; destacado?: boolean; culqi_public_key: string;
};
type Enlace = {
  negocio: string; email: string | null; email_cobro?: string | null; estado: string | null; plan_actual: string | null; vence: string | null;
  enlace_expira: string; plan_sugerido_id: string | null; planes: Plan[];
};
type Auth3DS = { eci: string; xid?: string; cavv: string; protocolVersion: string; directoryServerTransactionId?: string };
type Fase =
  | { tipo: 'cargando' }
  | { tipo: 'error'; mensaje: string; red?: boolean }
  | { tipo: 'elegir' }
  | { tipo: 'procesando'; mensaje: string }
  | { tipo: 'exito'; mensaje: string; plan: string; vence: string | null };

const w = () => window as unknown as Record<string, any>; // eslint-disable-line
const hoyISO = () => new Date().toISOString().slice(0, 10);
const fecha = (iso: string | null) =>
  iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
const sumarDias = (iso: string, dias: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + dias);
  return d.toISOString().slice(0, 10);
};
/** "Failed to fetch" / "NetworkError…" → un mensaje que entienda el cliente. */
const mensajeRed = (e: unknown, porDefecto: string) =>
  e instanceof TypeError ? 'No pudimos conectar con CaseritoAI. Revisa tu internet e intenta de nuevo en un momento.'
    : e instanceof Error ? e.message : porDefecto;
const linkWhatsApp = (texto: string) => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto)}`;

function cargarScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement('script');
    s.src = src; s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(src));
    document.head.appendChild(s);
  });
}

// ─── Piezas visuales ─────────────────────────────────────────────────────────

function Pasos({ actual }: { actual: 1 | 2 | 3 }) {
  const items = ['Elige tu plan', 'Paga', 'Listo'];
  return (
    <ol className="flex items-center gap-2 mb-8 text-xs sm:text-sm">
      {items.map((t, i) => {
        const n = i + 1;
        const hecho = n < actual, activo = n === actual;
        return (
          <li key={t} className="flex items-center gap-2 flex-1">
            <span className={`w-7 h-7 rounded-full flex items-center justify-center font-bold flex-shrink-0
              ${hecho ? 'bg-emerald-600 text-white' : activo ? 'bg-[#2C4257] text-white' : 'bg-slate-200 text-slate-500'}`}>
              {hecho ? '✓' : n}
            </span>
            <span className={activo ? 'font-semibold text-slate-900' : 'text-slate-500'}>{t}</span>
            {n < 3 && <span className="flex-1 h-px bg-slate-200 hidden sm:block" />}
          </li>
        );
      })}
    </ol>
  );
}

function Tarjeta({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 ${className}`}>{children}</div>;
}

/** Pedir el enlace personal con el correo del administrador. */
function PedirEnlace({ titulo, subtitulo }: { titulo: string; subtitulo: string }) {
  const [email, setEmail] = useState('');
  const [estado, setEstado] = useState<'libre' | 'enviando' | 'enviado' | 'error'>('libre');
  const [mensaje, setMensaje] = useState('');

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setEstado('enviando');
    try {
      const r = await fetch(`${API}/api/v1/pagos/solicitar-enlace`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim() }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(r.status === 422 ? 'Revisa que el correo esté bien escrito.' : 'No se pudo enviar. Intenta de nuevo.');
      setMensaje(j.mensaje || 'Te enviamos el enlace a tu correo.');
      setEstado('enviado');
    } catch (err) {
      setMensaje(mensajeRed(err, 'No se pudo enviar.'));
      setEstado('error');
    }
  };

  if (estado === 'enviado') {
    return (
      <Tarjeta className="text-center">
        <div className="text-5xl mb-3">📬</div>
        <h2 className="text-xl font-bold mb-2">Revisa tu correo</h2>
        <p className="text-slate-600 mb-1">{mensaje}</p>
        <p className="text-sm text-slate-500">El enlace vence en 72 horas.</p>
        <button type="button" onClick={() => setEstado('libre')} className="mt-5 text-sm text-[#2C4257] underline">
          Usar otro correo
        </button>
      </Tarjeta>
    );
  }
  return (
    <Tarjeta>
      <h2 className="text-xl font-bold mb-1">{titulo}</h2>
      <p className="text-slate-600 text-sm mb-5">{subtitulo}</p>
      <form onSubmit={enviar} className="space-y-3">
        <label className="block text-sm font-medium text-slate-700" htmlFor="email">Correo del administrador</label>
        <input id="email" type="email" required autoComplete="email" inputMode="email" value={email}
          onChange={(e) => setEmail(e.target.value)} placeholder="tucorreo@gmail.com"
          className="w-full rounded-xl border border-slate-300 px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-[#2C4257]" />
        {estado === 'error' && <p className="text-sm text-red-600">{mensaje}</p>}
        <button type="submit" disabled={estado === 'enviando'}
          className="w-full bg-[#2C4257] text-white py-3.5 rounded-xl font-bold disabled:opacity-60">
          {estado === 'enviando' ? 'Enviando…' : 'Enviarme el enlace de pago'}
        </button>
      </form>
      <p className="text-xs text-slate-500 mt-4">
        Es el mismo correo con el que entras a la app. Por seguridad, el enlace solo llega a ese correo.
      </p>
    </Tarjeta>
  );
}

function Ayuda({ negocio }: { negocio?: string }) {
  return (
    <p className="text-center text-sm text-slate-600 mt-8">
      ¿Dudas o prefieres pagar con Yape?{' '}
      <a className="text-emerald-700 font-semibold underline"
        href={linkWhatsApp(`Hola, necesito ayuda con el pago de mi plan de CaseritoAI${negocio ? ` (${negocio})` : ''}.`)}>
        Escríbenos por WhatsApp
      </a>
    </p>
  );
}

// ─── Sin enlace: autoservicio ────────────────────────────────────────────────

function SinEnlace() {
  const { planes } = usePlanes();
  return (
    <div className="max-w-xl mx-auto px-4 py-10">
      <h1 className="text-2xl sm:text-3xl font-bold mb-2">Paga tu plan de CaseritoAI</h1>
      <p className="text-slate-600 mb-6">En 3 pasos y en menos de 2 minutos.</p>
      <ol className="grid grid-cols-3 gap-2 mb-6 text-center text-xs sm:text-sm">
        {['Escribe tu correo', 'Abre el enlace que te llega', 'Paga con tarjeta'].map((t, i) => (
          <li key={t} className="bg-white border border-slate-200 rounded-xl p-3">
            <span className="block w-7 h-7 mx-auto mb-1 rounded-full bg-[#2C4257] text-white font-bold leading-7">{i + 1}</span>
            {t}
          </li>
        ))}
      </ol>
      <PedirEnlace titulo="Recibe tu enlace de pago" subtitulo="Te lo enviamos al correo del administrador del negocio." />
      <div className="mt-8">
        <p className="text-sm font-semibold text-slate-700 mb-2">Precios vigentes</p>
        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
          {planes.map((p) => (
            <div key={p.id} className="flex justify-between items-center px-4 py-3 text-sm">
              <span><strong>{p.nombre}</strong> <span className="text-slate-500">· {celulares(p.dispositivos)}</span></span>
              <span className="font-bold whitespace-nowrap">{soles(p.precio_cents)}<span className="text-slate-500 font-normal">{periodo(p.duracion_dias)}</span></span>
            </div>
          ))}
        </div>
      </div>
      <Ayuda />
    </div>
  );
}

// ─── Con enlace: elegir → pagar → listo ──────────────────────────────────────

function ConEnlace({ token }: { token: string }) {
  const [datos, setDatos] = useState<Enlace | null>(null);
  const [planId, setPlanId] = useState('');
  const [fase, setFase] = useState<Fase>({ tipo: 'cargando' });
  const [aviso, setAviso] = useState('');
  const tokenCulqi = useRef<{ id: string; device: string | null } | null>(null);
  const huella = useRef<Promise<string | null>>(Promise.resolve(null));
  // Culqi3DS avisa por postMessage también fuera de la validación (p. ej. al generar la
  // huella). Solo se escuchan sus mensajes mientras el banco está validando.
  const en3DS = useRef(false);

  const [intento, setIntento] = useState(0);
  useEffect(() => {
    setFase({ tipo: 'cargando' });
    fetch(`${API}/api/v1/pagos/enlace/${encodeURIComponent(token)}`)
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.detail || 'No se pudo abrir el enlace de pago.');
        return j as Enlace;
      })
      .then((d) => {
        setDatos(d);
        const p = d.planes.find((x) => x.id === d.plan_sugerido_id) || d.planes.find((x) => x.destacado) || d.planes[0];
        setPlanId(p?.id || '');
        setFase({ tipo: 'elegir' });
      })
      .catch((e) => setFase({ tipo: 'error', red: e instanceof TypeError, mensaje: mensajeRed(e, 'No se pudo abrir el enlace de pago.') }));
  }, [token, intento]);

  const plan = datos?.planes.find((p) => p.id === planId) || null;
  const volverAElegir = (msg: string) => { en3DS.current = false; tokenCulqi.current = null; setAviso(msg); setFase({ tipo: 'elegir' }); };

  const iniciar3DS = useCallback((idToken: string) => {
    if (!plan) return;
    try {
      en3DS.current = true;
      const C3 = w().Culqi3DS;
      C3.reset();
      C3.settings = { charge: { totalAmount: plan.precio_cents, returnUrl: window.location.origin, currency: 'PEN' }, card: { email: datos?.email_cobro || '' } };
      C3.options = {
        showModal: true, showLoading: true, showIcon: true,
        closeModalAction: () => volverAElegir('Cancelaste la validación del banco. No se hizo ningún cobro.'),
        style: { btnColor: '#2C4257', btnTextColor: '#FFFFFF' },
      };
      C3.initAuthentication(idToken);
    } catch {
      volverAElegir('No se pudo iniciar la validación del banco. Intenta de nuevo.');
    }
  }, [plan, datos]);

  // El servidor cobra con el token de Culqi (y reintenta con 3DS si el banco lo pide).
  const cobrar = useCallback(async (auth3ds?: Auth3DS) => {
    const t = tokenCulqi.current;
    if (!t || !plan) return;
    setFase({ tipo: 'procesando', mensaje: 'Procesando tu pago… no cierres esta página.' });
    try {
      const r = await fetch(`${API}/api/v1/pagos/enlace/${encodeURIComponent(token)}/cobrar`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan_id: plan.id, culqi_token: t.id, device_finger_print_id: t.device || undefined, authentication_3DS: auth3ds }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.detail || 'No se pudo procesar el pago. No se hizo ningún cobro.');
      if (j.requiere_3ds && !auth3ds) {
        setFase({ tipo: 'procesando', mensaje: 'Tu banco necesita confirmar que eres tú…' });
        iniciar3DS(t.id);
      } else if (j.requiere_3ds) {
        throw new Error('Tu banco no confirmó la operación. Intenta de nuevo o usa otra tarjeta.');
      } else {
        try { sessionStorage.removeItem('caseritoai_pago_t'); } catch { /* nada */ }
        setFase({ tipo: 'exito', mensaje: j.mensaje || 'Pago exitoso', plan: plan.nombre, vence: j.vencimiento || null });
      }
    } catch (e) {
      volverAElegir(mensajeRed(e, 'No se pudo procesar el pago.'));
    }
  }, [plan, token, iniciar3DS]);

  // Resultado de la validación del banco (Culqi3DS avisa con un mensaje del mismo origen).
  useEffect(() => {
    const oir = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      let r = event.data;
      if (typeof r === 'string') { try { r = JSON.parse(r); } catch { return; } }
      if (!r || typeof r !== 'object' || !en3DS.current) return;
      if (r.parameters3DS) { en3DS.current = false; cobrar(r.parameters3DS as Auth3DS); }
      else if (r.error) volverAElegir(String(r.error));
    };
    window.addEventListener('message', oir, false);
    return () => window.removeEventListener('message', oir, false);
  }, [cobrar]);

  // Formulario oficial de Culqi → token de un solo uso.
  const pagar = async () => {
    if (!plan) return;
    setAviso('');
    if (!plan.culqi_public_key) { setAviso('El pago en línea no está disponible ahora. Escríbenos por WhatsApp.'); return; }
    setFase({ tipo: 'procesando', mensaje: 'Abriendo el formulario seguro de Culqi…' });
    try {
      await Promise.all([cargarScript('https://js.culqi.com/checkout-js'), cargarScript('https://3ds.culqi.com')]);
    } catch {
      volverAElegir('No se pudo cargar la plataforma de pago. Revisa tu conexión e intenta de nuevo.');
      return;
    }
    try {
      // Culqi3DS exige 'settings' antes de generar la huella del dispositivo.
      const C3 = w().Culqi3DS;
      C3.publicKey = plan.culqi_public_key;
      C3.settings = { charge: { totalAmount: plan.precio_cents, returnUrl: window.location.origin, currency: 'PEN' }, card: { email: datos?.email_cobro || '' } };
      huella.current = Promise.resolve(C3.generateDevice()).catch(() => null);
    } catch { huella.current = Promise.resolve(null); }
    try {
      const culqi = new (w().CulqiCheckout)(plan.culqi_public_key, {
        settings: { title: `CaseritoAI — ${plan.nombre}`, currency: 'PEN', amount: plan.precio_cents },
        client: datos?.email_cobro ? { email: datos.email_cobro } : {},
        options: {
          lang: 'es', installments: false, modal: true,
          paymentMethods: { tarjeta: true, yape: false, billetera: false, bancaMovil: false, agente: false, cuotealo: false },
        },
        appearance: {
          theme: 'default', hiddenCulqiLogo: false, menuType: 'select', buttonCardPayText: `Pagar ${soles(plan.precio_cents)}`,
          defaultStyle: { bannerColor: '#2C4257', buttonBackground: '#2C4257', menuColor: '#2C4257', linksColor: '#2C4257', buttonTextColor: '#FFFFFF', priceColor: '#2C4257' },
        },
      });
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
          volverAElegir(err.user_message || err.merchant_message || 'No se pudo procesar el pago.');
        }
      };
      setFase({ tipo: 'elegir' });
      culqi.open();
    } catch {
      volverAElegir('No se pudo abrir la plataforma de pago. Intenta de nuevo en unos minutos.');
    }
  };

  if (fase.tipo === 'cargando') return <div className="max-w-xl mx-auto px-4 py-20 text-center text-slate-600">Cargando tu enlace de pago…</div>;

  if (fase.tipo === 'error' && fase.red) {
    // Sin conexión con el servidor: el enlace puede estar bien, se reintenta.
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="text-5xl mb-4">📶</div>
        <h1 className="text-xl font-bold mb-2">No pudimos conectar</h1>
        <p className="text-slate-600 mb-6">{fase.mensaje}</p>
        <button type="button" onClick={() => setIntento((n) => n + 1)}
          className="bg-[#2C4257] text-white px-6 py-3 rounded-xl font-bold">Reintentar</button>
        <Ayuda />
      </div>
    );
  }

  if (fase.tipo === 'error') {
    return (
      <div className="max-w-xl mx-auto px-4 py-10">
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-5 mb-6">
          <p className="font-bold text-amber-900 mb-1">Este enlace ya no sirve</p>
          <p className="text-sm text-amber-900">{fase.mensaje}</p>
        </div>
        <PedirEnlace titulo="Pide un enlace nuevo" subtitulo="Escribe el correo del administrador y te llega al instante." />
        <Ayuda />
      </div>
    );
  }

  if (fase.tipo === 'exito') {
    return (
      <div className="max-w-xl mx-auto px-4 py-10">
        <Pasos actual={3} />
        <Tarjeta className="text-center">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-emerald-100 text-emerald-700 text-3xl flex items-center justify-center">✓</div>
          <h1 className="text-2xl font-bold mb-2">¡Listo! Tu plan está activo</h1>
          <p className="text-slate-700">{fase.plan}{fase.vence ? ` · válido hasta el ${fecha(fase.vence)}` : ''}</p>
          <p className="text-sm text-slate-500 mt-1">{fase.mensaje}</p>
          <div className="mt-6 text-left bg-slate-50 rounded-xl p-4 text-sm text-slate-700">
            <p className="font-semibold mb-1">Ahora vuelve a la app</p>
            <p>Si todavía no ves tu plan activo, entra a <strong>Suscripción</strong> y toca <strong>«Actualizar estado»</strong>.</p>
          </div>
        </Tarjeta>
      </div>
    );
  }

  const procesando = fase.tipo === 'procesando';
  const base = datos?.estado === 'ACTIVA' && datos.vence && datos.vence > hoyISO() ? datos.vence : hoyISO();
  const nuevoVence = plan ? sumarDias(base, plan.duracion_dias) : null;

  return (
    <div className="max-w-xl mx-auto px-4 py-8 pb-32 sm:pb-10">
      <Pasos actual={procesando && tokenCulqi.current ? 2 : 1} />

      <Tarjeta className="mb-5">
        <p className="text-xs uppercase tracking-wide text-slate-500">Negocio</p>
        <p className="text-lg font-bold">{datos?.negocio}</p>
        <p className="text-sm text-slate-600 mt-1">
          {datos?.estado === 'ACTIVA' && datos.plan_actual
            ? <>Plan actual: <strong>{datos.plan_actual}</strong>{datos.vence ? ` · vence el ${fecha(datos.vence)}` : ''}</>
            : datos?.estado === 'TRIAL' ? 'Estás en la prueba gratuita.' : 'Tu plan no está activo.'}
        </p>
      </Tarjeta>

      <h2 className="font-bold mb-3">1. Elige tu plan</h2>
      <div role="radiogroup" className="space-y-3 mb-5">
        {datos?.planes.map((p) => {
          const sel = p.id === planId;
          return (
            <button key={p.id} type="button" role="radio" aria-checked={sel} disabled={procesando} onClick={() => setPlanId(p.id)}
              className={`w-full text-left rounded-2xl border-2 p-4 flex items-center gap-4 transition-colors
                ${sel ? 'border-[#2C4257] bg-blue-50' : 'border-slate-200 bg-white hover:border-slate-400'}`}>
              <span className={`w-5 h-5 rounded-full border-2 flex-shrink-0 ${sel ? 'border-[#2C4257] bg-[#2C4257] ring-4 ring-blue-100' : 'border-slate-300'}`} />
              <span className="flex-1 min-w-0">
                {p.destacado && <span className="inline-block mb-1 text-[10px] font-bold bg-emerald-600 text-white px-2 py-0.5 rounded-full">Más elegido</span>}
                <span className="font-bold block">{p.nombre}</span>
                <span className="text-xs text-slate-500">{celulares(p.dispositivos)}{p.minutos_voz_mes ? ` · ${p.minutos_voz_mes} min de voz al mes` : ''}</span>
              </span>
              <span className="text-right whitespace-nowrap">
                <span className="text-lg font-extrabold block">{soles(p.precio_cents)}</span>
                <span className="text-xs text-slate-500">{periodo(p.duracion_dias)}</span>
              </span>
            </button>
          );
        })}
      </div>

      {plan && (
        <Tarjeta className="mb-5 bg-slate-50">
          <h2 className="font-bold mb-3">2. Resumen</h2>
          <dl className="text-sm space-y-2">
            <div className="flex justify-between"><dt className="text-slate-600">Plan</dt><dd className="font-semibold">{plan.nombre}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-600">Activo hasta</dt><dd className="font-semibold">{fecha(nuevoVence)}</dd></div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base"><dt className="font-bold">Total a pagar</dt><dd className="font-extrabold">{soles(plan.precio_cents)}</dd></div>
          </dl>
          {datos?.estado === 'ACTIVA' && <p className="text-xs text-slate-500 mt-2">Los días que te quedan se suman: no pierdes nada.</p>}
        </Tarjeta>
      )}

      {aviso && <div role="alert" className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">{aviso}</div>}

      {/* Botón fijo abajo en celular; normal en pantallas grandes */}
      <div className="fixed sm:static bottom-0 inset-x-0 bg-white sm:bg-transparent border-t sm:border-0 border-slate-200 p-4 sm:p-0 z-10">
        <div className="max-w-xl mx-auto">
          <button type="button" onClick={pagar} disabled={!plan || procesando}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-4 rounded-xl font-bold text-lg disabled:opacity-60">
            {procesando ? fase.mensaje : plan ? `Pagar ${soles(plan.precio_cents)} con tarjeta` : 'Elige un plan'}
          </button>
          <p className="text-[11px] sm:text-xs text-slate-500 text-center mt-2">
            🔒 Pago seguro con Culqi · Visa, Mastercard, Amex y Diners · tu tarjeta no pasa por CaseritoAI
          </p>
        </div>
      </div>

      {datos && <p className="text-xs text-slate-400 text-center mt-4">Enlace personal: vence el {fecha(datos.enlace_expira)} y sirve para un solo pago.</p>}
      <Ayuda negocio={datos?.negocio} />
    </div>
  );
}

const CLAVE_SESION = 'caseritoai_pago_t';

/**
 * [v2.3] Seguridad: el código del enlace se saca de la barra de direcciones apenas
 * carga (no queda en el historial ni en capturas, ni se envía a terceros como página
 * de origen) y se guarda solo en esta pestaña (sessionStorage) por si recarga.
 */
function Contenido() {
  const enUrl = useSearchParams().get('t') || '';
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    let t = enUrl;
    try {
      if (t) sessionStorage.setItem(CLAVE_SESION, t);
      else t = sessionStorage.getItem(CLAVE_SESION) || '';
    } catch { /* sin sessionStorage: se usa el de la URL */ }
    if (enUrl) window.history.replaceState(null, '', window.location.pathname);
    setToken(t);
  }, [enUrl]);
  if (token === null) return <div className="py-20 text-center text-slate-600">Cargando…</div>;
  return token ? <ConEnlace token={token} /> : <SinEnlace />;
}

export default function PagarPage() {
  return (
    <div className="min-h-screen bg-[#FAFAF9] text-slate-900">
      <header className="bg-[#2C4257] text-white">
        <div className="max-w-xl mx-auto px-4 py-4 flex items-center gap-3">
          <a href="/" className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center p-1.5">
              <img src="/logo.png" alt="" className="w-full h-full object-contain" />
            </span>
            <span className="font-bold">CaseritoAI</span>
          </a>
          <span className="ml-auto text-xs text-slate-300">🔒 Pago seguro</span>
        </div>
      </header>
      <Suspense fallback={<div className="py-20 text-center text-slate-600">Cargando…</div>}>
        <Contenido />
      </Suspense>
      <footer className="py-8 flex flex-wrap justify-center gap-4 text-xs text-slate-500">
        <a href="/terminos">Términos</a><a href="/reembolsos">Reembolsos</a><a href="/privacidad">Privacidad</a><a href="/reclamaciones">Libro de reclamaciones</a>
      </footer>
    </div>
  );
}
