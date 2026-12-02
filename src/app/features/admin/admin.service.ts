import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription, catchError, defer, finalize, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth.service';
import { Usuario } from '../../core/models/usuario.model';
import { extraerMensajeError } from '../../core/models/api-error.model';
import { CONSERVAR_SESION_EN_403 } from '../../core/interceptors/error.interceptor';
import { PLANES_ADMIN } from './admin-plan.config';

@Injectable()
export class AdminService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly api = `${environment.apiUrl}/api/v1/admin/usuarios`;
  private consulta?: Subscription;
  readonly usuarios = signal<Usuario[]>([]);
  readonly cargando = signal(false);
  readonly cargado = signal(false);
  readonly ocupado = signal<number | null>(null);
  readonly error = signal('');
  readonly accesoDenegado = signal(false);
  readonly ultimaActualizacion = signal<Date | null>(null);
  readonly activos = computed(() => this.usuarios().filter(u => u.activo).length);
  readonly premium = computed(() => this.usuarios().filter(u => u.rol === 'CLIENTE' && u.planNombre === 'Plan Premium').length);
  readonly administradores = computed(() => this.usuarios().filter(u => u.rol === 'ADMIN').length);
  private opciones() { return { context: new HttpContext().set(CONSERVAR_SESION_EN_403, true) }; }

  cargar(): void {
    if (this.cargando() || this.ocupado() !== null) return;
    if (this.auth.getRol() !== 'ADMIN') { this.denegar(); return; }
    this.cargando.set(true); this.error.set('');
    this.consulta = this.http.get<Usuario[]>(this.api, this.opciones()).pipe(
      takeUntilDestroyed(this.destroyRef), finalize(() => this.cargando.set(false))
    ).subscribe({
      next: usuarios => {
        this.usuarios.set([...usuarios].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')));
        this.cargado.set(true); this.accesoDenegado.set(false); this.ultimaActualizacion.set(new Date());
      },
      error: err => this.tratarError(err, 'No pudimos cargar los usuarios. Inténtalo de nuevo.')
    });
  }

  cambiarPlan(id: number, planId: number): Observable<Usuario> {
    return this.mutar(id, () => {
      if (!PLANES_ADMIN.some(p => p.id === planId)) return throwError(() => new Error('Selecciona un plan válido.'));
      return this.http.put<Usuario>(`${this.api}/${id}/plan`, { planId }, this.opciones());
    });
  }
  cambiarEstado(id: number): Observable<Usuario> {
    return this.mutar(id, () => id === this.auth.getUsuarioId()
      ? throwError(() => new Error('No puedes desactivar tu propia cuenta desde esta sesión.'))
      : this.http.put<Usuario>(`${this.api}/${id}/estado`, {}, this.opciones()));
  }
  private mutar(id: number, operacion: () => Observable<Usuario>): Observable<Usuario> {
    return defer(() => {
      if (this.auth.getRol() !== 'ADMIN' || this.accesoDenegado()) return throwError(() => new Error('No tienes permiso de administración.'));
      if (this.ocupado() !== null) return throwError(() => new Error('Espera a que termine la operación actual.'));
      this.consulta?.unsubscribe();
      this.ocupado.set(id); this.error.set('');
      return operacion().pipe(
        takeUntilDestroyed(this.destroyRef),
        tap(usuario => {
          this.usuarios.update(usuarios => usuarios.map(u => u.id === usuario.id ? usuario : u));
          this.ultimaActualizacion.set(new Date());
        }),
        catchError(err => {
          this.tratarError(err, 'No pudimos guardar el cambio. Comprueba los datos y vuelve a intentarlo.');
          return throwError(() => err);
        }),
        finalize(() => this.ocupado.set(null))
      );
    });
  }
  private denegar(): void {
    this.usuarios.set([]); this.accesoDenegado.set(true);
    this.error.set('Tu cuenta no tiene permiso para administrar usuarios.');
  }
  private tratarError(err: unknown, alternativo: string): void {
    if (err instanceof HttpErrorResponse && (err.status === 401 || err.status === 403)) { this.denegar(); return; }
    this.error.set(extraerMensajeError(err, alternativo));
  }
}
