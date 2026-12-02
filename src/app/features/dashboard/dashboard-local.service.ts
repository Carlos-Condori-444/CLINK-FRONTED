import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { AuthService } from '../../core/services/auth.service';
import { Campana, Enlace } from './dashboard.models';

type EdicionEnlace = Pick<Enlace, 'nombrePersonal' | 'fuente'>;
type EdicionCampana = Pick<Campana, 'nombre' | 'descripcion' | 'fechaInicio' | 'fechaFin'>;
interface DatosLocales {
  enlaces: Record<number, EdicionEnlace>;
  campanas: Record<number, EdicionCampana>;
  etiquetas: Partial<Record<number, { id: number; nombre: string }[]>>;
  campanaEnlace: Record<number, { id: number; nombre: string }>;
}
const vacios = (): DatosLocales => ({
  enlaces: {},
  campanas: {},
  etiquetas: {},
  campanaEnlace: {},
});

/** Metadatos de presentación locales. Nunca reemplazan la URL ni las métricas del servidor. */
@Injectable()
export class DashboardLocalService {
  private readonly auth = inject(AuthService);
  private readonly navegador = isPlatformBrowser(inject(PLATFORM_ID));
  readonly datos = signal<DatosLocales>(this.leer());
  private get clave(): string {
    return `clink:v1:presentacion:${this.auth.getUsuarioId()}`;
  }
  private leer(): DatosLocales {
    try {
      if (!this.navegador || !this.auth.getUsuarioId()) return vacios();
      const valor = JSON.parse(localStorage.getItem(this.clave) ?? 'null');
      return valor &&
        ['enlaces', 'campanas', 'etiquetas', 'campanaEnlace'].every(
          (k) => valor[k] && typeof valor[k] === 'object' && !Array.isArray(valor[k]),
        )
        ? valor
        : vacios();
    } catch {
      return vacios();
    }
  }
  private guardar(datos: DatosLocales): void {
    if (!this.navegador || !this.auth.getUsuarioId())
      throw new Error('Inicia sesión para guardar en este navegador.');
    // Si el almacenamiento está bloqueado, el formulario conserva los datos y muestra el error.
    localStorage.setItem(this.clave, JSON.stringify(datos));
    this.datos.set(datos);
  }
  enlace(enlace: Enlace): Enlace {
    return { ...enlace, ...this.datos().enlaces[enlace.id] };
  }
  campana<T extends { id: number }>(campana: T): T {
    return { ...campana, ...this.datos().campanas[campana.id] };
  }
  editarEnlace(id: number, valor: EdicionEnlace): void {
    this.guardar({ ...this.datos(), enlaces: { ...this.datos().enlaces, [id]: valor } });
  }
  editarCampana(id: number, valor: EdicionCampana): void {
    this.guardar({ ...this.datos(), campanas: { ...this.datos().campanas, [id]: valor } });
  }
  registrarAsignacion(
    enlaceId: number,
    recurso: { id: number; nombre: string },
    etiqueta: boolean,
  ): void {
    const datos = this.datos();
    this.guardar(
      etiqueta
        ? {
            ...datos,
            etiquetas: {
              ...datos.etiquetas,
              [enlaceId]: [
                ...(datos.etiquetas[enlaceId] ?? []).filter((e) => e.id !== recurso.id),
                recurso,
              ],
            },
          }
        : { ...datos, campanaEnlace: { ...datos.campanaEnlace, [enlaceId]: recurso } },
    );
  }
}
