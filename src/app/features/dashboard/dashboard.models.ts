export type EstadoEnlace = 'ACTIVO' | 'INACTIVO' | 'EXPIRADO' | 'ELIMINADO';
export interface Enlace {
  id: number;
  urlOriginal: string;
  urlCorta: string;
  codigo: string;
  alias: string | null;
  nombrePersonal: string | null;
  fuente: string | null;
  clicsTotal: number;
  clicsMovil: number;
  clicsDesktop: number;
  fechaExpiracion: string | null;
  fechaCreacion: string;
  estado: EstadoEnlace;
}
export interface CrearEnlace {
  urlOriginal: string;
  alias?: string;
  nombrePersonal?: string;
  fuente?: string;
}
export interface CodigoQr {
  id: number;
  tipo: 'INDEPENDIENTE' | 'ENLACE';
  urlDestino: string;
  codigo: string;
  imagenBase64: string;
  clicsTotal: number;
  fechaCreacion: string;
  activo: boolean;
}
export interface CrearQr {
  tipo: 'INDEPENDIENTE' | 'ENLACE';
  urlDestino?: string;
  enlaceId?: number;
}
export interface Etiqueta {
  id: number;
  nombre: string;
  color: string | null;
  fechaCreacion: string;
}
export interface Campana {
  id: number;
  nombre: string;
  descripcion: string | null;
  fechaInicio: string | null;
  fechaFin: string | null;
  activo: boolean;
}
export function esUrlDeEnlacePropio(url: string, enlaces: Enlace[]): boolean {
  const normalizar = (valor: string): string => {
    try { const u = new URL(valor); return u.origin + u.pathname.replace(/\/$/, ''); }
    catch { return ''; }
  };
  const destino = normalizar(url);
  return !!destino && enlaces.some(e => normalizar(e.urlCorta) === destino);
}
export function estadoActual(enlace: Enlace, ahora = Date.now()): EstadoEnlace {
  if (enlace.estado === 'ACTIVO' && enlace.fechaExpiracion &&
      new Date(enlace.fechaExpiracion).getTime() <= ahora) return 'EXPIRADO';
  return enlace.estado;
}
