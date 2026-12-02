import { HttpClient } from '@angular/common/http';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription, catchError, defer, filter, finalize, forkJoin, fromEvent, map, merge, of, switchMap, tap, throwError, timer } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth.service';
import { Usuario } from '../../core/models/usuario.model';
import { extraerMensajeError } from '../../core/models/api-error.model';
import { Campana, CodigoQr, CrearEnlace, CrearQr, Enlace, Etiqueta, estadoActual, esUrlDeEnlacePropio } from './dashboard.models';

@Injectable()
export class DashboardService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private recarga?: Subscription;
  private actualizacionIniciada = false;
  private readonly api = `${environment.apiUrl}/api/v1`;
  readonly perfil = signal<Usuario | null>(null);
  readonly enlaces = signal<Enlace[]>([]);
  readonly qrs = signal<CodigoQr[]>([]);
  readonly fuentes = signal<Record<string, number> | null>(null);
  readonly cargando = signal(false);
  readonly error = signal('');
  readonly ultimaActualizacion = signal<Date | null>(null);
  readonly intervaloActualizacion = 15_000;
  readonly ahora = signal(Date.now());
  readonly esPremium = computed(() => this.perfil()?.planNombre === 'Plan Premium');
  readonly sesionIncompleta = computed(() => !this.auth.getUsuarioId());
  readonly totalClics = computed(() => this.enlaces().reduce((s, e) => s + e.clicsTotal, 0));
  readonly enlacesActivos = computed(() => this.enlaces().filter(e => estadoActual(e, this.ahora()) === 'ACTIVO'));
  readonly activos = computed(() => this.enlacesActivos().length);
  readonly usados = computed(() => this.activos() + this.qrs().filter(q => q.activo && q.tipo === 'INDEPENDIENTE').length);
  readonly limite = computed(() => Math.max(0, Math.min(10, this.perfil()?.limiteRecursos ?? 0)));
  readonly limiteAlcanzado = computed(() => !!this.perfil() && !this.esPremium() && this.usados() >= this.limite());
  readonly puedeCrear = computed(() => !!this.perfil()?.activo && !this.error() && !this.limiteAlcanzado());
  readonly dispositivos = computed(() => {
    const movil = this.enlaces().reduce((s, e) => s + e.clicsMovil, 0);
    const desktop = this.enlaces().reduce((s, e) => s + e.clicsDesktop, 0);
    return [
      { nombre: 'Móvil', valor: movil, color: '#7560db' },
      { nombre: 'Escritorio', valor: desktop, color: '#b8a8ef' },
      { nombre: 'Otros', valor: Math.max(0, this.totalClics() - movil - desktop), color: '#e4def6' }
    ];
  });
  readonly canales = computed(() => Object.entries(this.fuentes() ?? {})
    .map(([nombre, valor]) => ({ nombre: nombre === 'null' || !nombre ? 'Directo / sin referencia' : nombre, valor }))
    .sort((a, b) => b.valor - a.valor));

  iniciarActualizacionAutomatica(): void {
    const ventana = this.document.defaultView;
    if (this.actualizacionIniciada || !isPlatformBrowser(this.platformId) || !ventana) return;
    this.actualizacionIniciada = true;
    merge(
      timer(this.intervaloActualizacion, this.intervaloActualizacion),
      fromEvent(this.document, 'visibilitychange'),
      fromEvent(ventana, 'focus'),
      fromEvent(ventana, 'online')
    ).pipe(
      filter(() => !this.document.hidden && ventana.navigator.onLine && this.auth.isAuthenticated()),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(() => this.cargar());
  }

  cargar(): void {
    this.ahora.set(Date.now());
    if (this.cargando()) return;
    const id = this.auth.getUsuarioId();
    if (!id) { this.error.set('Vuelve a iniciar sesión para cargar los datos de tu cuenta.'); return; }
    this.cargando.set(true);
    this.error.set('');
    this.recarga = forkJoin({
      perfil: this.http.get<Usuario>(`${this.api}/auth/perfil/${id}`),
      enlaces: this.http.get<Enlace[]>(`${this.api}/enlaces`),
      qrs: this.http.get<CodigoQr[]>(`${this.api}/qr`)
    }).pipe(
      switchMap(datos => {
        const consultas = (datos.perfil.planNombre === 'Plan Premium' ? datos.enlaces : []).map(e => this.http.get<Record<string, number>>(`${this.api}/clicks/enlace/${e.id}/fuente`));
        const fuentes$ = consultas.length ? forkJoin(consultas).pipe(
          map(resultados => {
            const total: Record<string, number> = Object.create(null);
            for (const fuente of resultados) for (const [nombre, valor] of Object.entries(fuente)) {
              total[nombre] = (total[nombre] ?? 0) + valor;
            }
            return total;
          }), catchError(() => of(null))
        ) : of({} as Record<string, number>);
        return fuentes$.pipe(map(fuentes => ({ ...datos, fuentes })));
      }),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.cargando.set(false))
    ).subscribe({
      next: datos => {
        this.perfil.set(datos.perfil);
        this.enlaces.set([...datos.enlaces].sort((a, b) => b.fechaCreacion.localeCompare(a.fechaCreacion)));
        this.qrs.set(datos.qrs);
        this.fuentes.set(datos.fuentes);
        this.ahora.set(Date.now());
        this.ultimaActualizacion.set(new Date());
      },
      error: err => this.error.set(extraerMensajeError(err, 'No pudimos cargar tu dashboard. Comprueba la conexión e inténtalo de nuevo.'))
    });
  }
  crear(data: CrearEnlace) {
    return defer(() => this.puedeCrear()
      ? this.http.post<Enlace>(`${this.api}/enlaces`, data)
      : throwError(() => new Error('No hay cupo disponible o el perfil no está disponible.'))).pipe(
      tap(enlace => {
        // Una consulta iniciada antes de guardar no debe sobrescribir el resultado nuevo.
        this.recarga?.unsubscribe();
        this.enlaces.update(enlaces => [enlace, ...enlaces.filter(e => e.id !== enlace.id)]);
      })
    );
  }
  eliminar(id: number) {
    return this.http.delete<void>(`${this.api}/enlaces/${id}`).pipe(
      tap(() => {
        this.recarga?.unsubscribe();
        this.enlaces.update(enlaces => enlaces.filter(e => e.id !== id));
      })
    );
  }
  descargarQr(id: number) { return this.http.get(`${this.api}/qr/${id}/descargar`, { responseType: 'blob' }); }
  crearQr(data: CrearQr) {
    return defer(() => {
      if (!this.puedeCrear() || (data.tipo === 'ENLACE' && !this.esPremium())) {
        return throwError(() => new Error('El tipo de QR no está permitido para tu plan o no tienes cupo.'));
      }
      if (data.tipo === 'INDEPENDIENTE' && esUrlDeEnlacePropio(data.urlDestino ?? '', this.enlaces())) {
        return throwError(() => new Error('Para un enlace propio, utiliza el tipo QR de enlace propio (Premium).'));
      }
      if (data.tipo === 'ENLACE' && !this.enlacesActivos().some(e => e.id === data.enlaceId)) {
        return throwError(() => new Error('Selecciona un enlace propio activo.'));
      }
      return this.http.post<CodigoQr>(`${this.api}/qr`, data);
    }).pipe(tap(qr => { this.recarga?.unsubscribe(); this.qrs.update(qrs => [qr, ...qrs]); }));
  }
  private premium<T>(operacion: () => Observable<T>): Observable<T> {
    return defer(() => this.esPremium() && this.perfil()?.activo
      ? operacion() : throwError(() => new Error('Esta función es exclusiva del plan Premium.')));
  }
  listarEtiquetas() { return this.premium(() => this.http.get<Etiqueta[]>(`${this.api}/etiquetas`)); }
  crearEtiqueta(nombre: string, color: string) { return this.premium(() => this.http.post<Etiqueta>(`${this.api}/etiquetas`, { nombre, color })); }
  eliminarEtiqueta(id: number) { return this.premium(() => this.http.delete<void>(`${this.api}/etiquetas/${id}`)); }
  asignarEtiqueta(enlaceId: number, etiquetaId: number) { return this.premium(() => this.http.post<void>(`${this.api}/etiquetas/enlace/${enlaceId}/etiqueta/${etiquetaId}`, {})); }
  listarCampanas() { return this.premium(() => this.http.get<Campana[]>(`${this.api}/campanas`)); }
  crearCampana(data: { nombre: string; descripcion?: string; fechaInicio?: string; fechaFin?: string }) { return this.premium(() => this.http.post<Campana>(`${this.api}/campanas`, data)); }
  eliminarCampana(id: number) { return this.premium(() => this.http.delete<void>(`${this.api}/campanas/${id}`)); }
  asignarCampana(enlaceId: number, campanaId: number) { return this.premium(() => this.http.post<void>(`${this.api}/campanas/${campanaId}/enlace/${enlaceId}`, {})); }
  exportarExcel() { return this.premium(() => this.http.get(`${this.api}/reportes/excel`, { responseType: 'blob' })); }
}
