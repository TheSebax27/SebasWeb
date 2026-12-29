// Revisa precios y avisa por Telegram. La llama pg_cron cada minuto (ver supabase/alertas_setup.sql).
// Secretos: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, ALERTAS_USUARIO_ID, CRON_SECRET.
// Se despliega con --no-verify-jwt: la protege el encabezado x-cron-secret.
import { crearClienteAdmin } from "../_shared/auth.ts";
import { analizar, puntaje, MINIMO_DIAS } from "../_shared/senales.ts";

const DIAS_HISTORIA = 90;
const MARGEN_REARME = 0.003;          // el precio debe alejarse 0,3 % para volver a avisar
const PAUSA_SENAL_MS = 6 * 3600_000;  // evita avisos repetidos si la señal oscila
const CODIGO = /^[A-Z0-9]{2,10}$/;

interface Estado {
  activo: string;
  moneda: string;
  objetivo_avisado: number | null;
  limite_avisado: number | null;
  senal: string | null;
  senal_en: string | null;
  serie: number[] | null;
  serie_fecha: string | null;
}

const num = (n: number) => n.toLocaleString("es", { maximumFractionDigits: 2 });

async function avisar(texto: string) {
  const r = await fetch(`https://api.telegram.org/bot${Deno.env.get("TELEGRAM_BOT_TOKEN")}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: Deno.env.get("TELEGRAM_CHAT_ID"), text: texto }),
  });
  // No se incluye la URL en el error porque lleva el token.
  if (!r.ok) throw new Error(`Telegram respondió ${r.status}`);
}

async function preciosVivos(activo: string): Promise<Record<string, string>> {
  const r = await fetch(`https://api.coinbase.com/v2/exchange-rates?currency=${activo}`);
  if (!r.ok) throw new Error(`Coinbase respondió ${r.status}`);
  return (await r.json())?.data?.rates ?? {};
}

async function historial(activo: string, moneda: string): Promise<number[]> {
  const a = activo.toLowerCase();
  const tasas = await Promise.all(
    Array.from({ length: DIAS_HISTORIA }, async (_, i) => {
      const fecha = new Date(Date.now() - (DIAS_HISTORIA - i) * 86_400_000).toISOString().slice(0, 10);
      try {
        const r = await fetch(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${fecha}/v1/currencies/${a}.json`);
        if (!r.ok) return null;
        const v = (await r.json())?.[a]?.[moneda.toLowerCase()];
        return typeof v === "number" && v > 0 ? v : null;
      } catch {
        return null;
      }
    }),
  );
  return tasas.filter((t): t is number => t !== null);
}

const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const secreto = Deno.env.get("CRON_SECRET");
  if (!secreto || req.headers.get("x-cron-secret") !== secreto) return responder({ error: "No autorizado" }, 401);

  const usuario = Deno.env.get("ALERTAS_USUARIO_ID");
  if (!usuario || !Deno.env.get("TELEGRAM_BOT_TOKEN") || !Deno.env.get("TELEGRAM_CHAT_ID")) {
    return responder({ error: "Faltan secretos de Telegram o ALERTAS_USUARIO_ID" }, 500);
  }

  try {
    const cuerpo = await req.json().catch(() => ({}));
    if (cuerpo?.prueba) {
      await avisar("✅ SebasWeb: los avisos de Telegram funcionan.");
      return responder({ ok: true });
    }

    const db = crearClienteAdmin();
    const [reglas, operaciones, estados] = await Promise.all([
      db.from("inversiones_activos").select("*").eq("usuario_id", usuario),
      db.from("inversiones_operaciones").select("tipo, activo, moneda, cantidad").eq("usuario_id", usuario),
      db.from("inversiones_alertas").select("*").eq("usuario_id", usuario),
    ]);
    const fallo = reglas.error ?? operaciones.error ?? estados.error;
    if (fallo) throw new Error(fallo.message);

    // Cantidad que se tiene de cada par: objetivo y límite solo aplican si aún hay posición.
    const tenencia = new Map<string, number>();
    for (const o of operaciones.data ?? []) {
      const par = `${o.activo}/${o.moneda}`;
      tenencia.set(par, (tenencia.get(par) ?? 0) + (o.tipo === "compra" ? 1 : -1) * Number(o.cantidad));
    }
    const pares = [...new Set([
      "USD/COP",
      ...tenencia.keys(),
      ...(reglas.data ?? []).map((r) => `${r.activo}/${r.moneda}`),
    ])];

    const vivos = new Map<string, Record<string, string>>();
    const errores: string[] = [];

    for (const par of pares) {
      try {
        const [activo, moneda] = par.split("/");
        if (!CODIGO.test(activo) || !CODIGO.test(moneda) || activo === moneda) continue;
        if (!vivos.has(activo)) vivos.set(activo, await preciosVivos(activo));
        const precio = Number(vivos.get(activo)![moneda]);
        if (!(precio > 0)) continue;

        const regla = (reglas.data ?? []).find((r) => r.activo === activo && r.moneda === moneda);
        const previo = (estados.data as Estado[] ?? []).find((e) => e.activo === activo && e.moneda === moneda);
        const estado: Estado = {
          activo, moneda,
          objetivo_avisado: previo?.objetivo_avisado ?? null,
          limite_avisado: previo?.limite_avisado ?? null,
          senal: previo?.senal ?? null,
          senal_en: previo?.senal_en ?? null,
          serie: previo?.serie ?? null,
          serie_fecha: previo?.serie_fecha ?? null,
        };
        const guardar = async () => {
          const { error } = await db.from("inversiones_alertas")
            .upsert({ usuario_id: usuario, ...estado }, { onConflict: "usuario_id,activo,moneda" });
          if (error) throw new Error(error.message);
        };

        // Precio de venta estimado, igual que en la web.
        const venta = Number(regla?.precio_venta);
        const compra = Number(regla?.precio_compra);
        const estimado = venta > 0 && compra >= venta ? precio * (2 * venta / (compra + venta)) : precio;

        if ((tenencia.get(par) ?? 0) > 1e-8) {
          const objetivo = regla?.objetivo == null ? null : Number(regla.objetivo);
          const limite = regla?.limite == null ? null : Number(regla.limite);

          if (objetivo !== null && estimado >= objetivo && Number(estado.objetivo_avisado) !== objetivo) {
            await avisar(`🟢 ${par}: llegó a tu objetivo.\nVenta estimada ${num(estimado)} (objetivo ${num(objetivo)}).\nConfirma el precio en ARQ.`);
            estado.objetivo_avisado = objetivo;
            await guardar();
          } else if (objetivo === null || estimado < objetivo * (1 - MARGEN_REARME)) {
            estado.objetivo_avisado = null;
          }

          if (limite !== null && estimado <= limite && Number(estado.limite_avisado) !== limite) {
            await avisar(`🔴 ${par}: tocó tu límite de pérdida.\nVenta estimada ${num(estimado)} (límite ${num(limite)}).\nConfirma el precio en ARQ.`);
            estado.limite_avisado = limite;
            await guardar();
          } else if (limite === null || estimado > limite * (1 + MARGEN_REARME)) {
            estado.limite_avisado = null;
          }
        }

        // El historial se descarga una vez al día.
        const hoy = new Date().toISOString().slice(0, 10);
        if (estado.serie_fecha !== hoy) {
          const serie = await historial(activo, moneda);
          if (serie.length >= MINIMO_DIAS) { estado.serie = serie; estado.serie_fecha = hoy; }
        }

        if (estado.serie && estado.serie.length >= MINIMO_DIAS) {
          const p = puntaje(analizar([...estado.serie, precio]));
          const senal = p >= 2 ? "compra" : p <= -2 ? "venta" : null;
          const reciente = estado.senal_en && Date.now() - Date.parse(estado.senal_en) < PAUSA_SENAL_MS;
          if (senal && senal !== estado.senal && !reciente) {
            await avisar(`${senal === "compra" ? "📉" : "📈"} ${par}: señal de ${senal} a ${num(precio)}.\nEs una regla automática y puede fallar; no es asesoría.`);
            estado.senal = senal;
            estado.senal_en = new Date().toISOString();
          } else if (!senal && !reciente) {
            estado.senal = null;
          }
        }

        await guardar();
      } catch (e) {
        errores.push(`${par}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }

    return responder({ revisados: pares.length, errores }, errores.length ? 500 : 200);
  } catch (e) {
    return responder({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
