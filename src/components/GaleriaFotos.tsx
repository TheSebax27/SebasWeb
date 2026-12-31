/* Piezas comunes de las galerías de tableros y sub-tableros. */
import { useEffect, useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { LazyImage, VisorImagen } from './UI';
import { miniatura, precargar } from '../lib/utils';

interface Foto { id: string; url_publica: string | null; descripcion: string | null }

const ANCHO = 280;

/** Foto completa, sin recortes, sobre su propio fondo difuminado. */
export function FotoTarjeta({ url, alt, prioridad, onVer }: { url: string | null; alt: string; prioridad: boolean; onVer: () => void }) {
  const src = url ?? '';
  return (
    <button type="button" onClick={onVer} onPointerEnter={() => precargar(url)} aria-label={`Ver ${alt}`}
      className="relative block w-full aspect-square overflow-hidden bg-gray-900 cursor-zoom-in">
      {src && <img src={miniatura(src, 80)} alt="" aria-hidden loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover blur-xl scale-110" />}
      <LazyImage ancho={ANCHO} src={src} alt={alt} priority={prioridad ? 'high' : 'auto'}
        wrapperClassName="absolute inset-0" className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-[1.04]" />
      <span aria-hidden className="absolute bottom-2 right-2 w-7 h-7 rounded-lg bg-gray-950/70 text-gray-50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
        <Maximize2 className="w-3.5 h-3.5" />
      </span>
    </button>
  );
}

/** Adelanta las miniaturas de la página siguiente. */
export function precargarMiniaturas(urls: (string | null)[]) {
  const ancho = window.devicePixelRatio > 1 ? ANCHO * 2 : ANCHO;
  for (const url of urls) if (url) new Image().src = miniatura(url, ancho);
}

/** Visor con flechas que sigue de una página a otra. */
export function useVisorGaleria({ fotos, pagina, porPagina, total, irAPagina, nombre }: {
  fotos: Foto[]; pagina: number; porPagina: number; total: number; irAPagina: (p: number) => void; nombre: string;
}) {
  const [indice, setIndice] = useState<number | null>(null);
  const pendiente = useRef<'primera' | 'ultima' | null>(null);
  // La página de las fotos que ya llegaron, para que el contador no salte mientras carga otra.
  const [paginaVista, setPaginaVista] = useState(pagina);

  // Al llegar las fotos de la otra página, se muestra la que toca.
  useEffect(() => {
    setPaginaVista(pagina);
    if (!pendiente.current || !fotos.length) return;
    setIndice(pendiente.current === 'primera' ? 0 : fotos.length - 1);
    pendiente.current = null;
  }, [fotos]);

  const foto = indice === null ? undefined : fotos[indice];
  const posicion = indice === null ? 0 : paginaVista * porPagina + indice + 1;

  function mover(paso: 1 | -1) {
    if (indice === null || pendiente.current) return;
    const nuevo = indice + paso;
    if (nuevo >= 0 && nuevo < fotos.length) { setIndice(nuevo); return; }
    pendiente.current = paso === 1 ? 'primera' : 'ultima';
    irAPagina(paginaVista + paso);
  }

  return {
    ver: setIndice,
    visor: (
      <VisorImagen src={foto?.url_publica ?? null} titulo={foto?.descripcion || nombre} detalle={`${posicion} de ${total}`}
        onClose={() => { pendiente.current = null; setIndice(null); }}
        onAnterior={posicion > 1 ? () => mover(-1) : undefined}
        onSiguiente={posicion < total ? () => mover(1) : undefined} />
    ),
  };
}
