import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import Swal from 'sweetalert2';
import { AuthService } from '../../core/services/auth.service';
import { extraerMensajeError } from '../../core/models/api-error.model';
import { DashboardLocalService } from './dashboard-local.service';
import { editarPresentacion } from './local-editor';
import { DashboardService } from './dashboard.service';
import { CodigoQr, CrearEnlace, CrearQr, Enlace, estadoActual } from './dashboard.models';
import { QrFormComponent } from './components/qr-form.component';
import { descargarArchivo, mostrarUpgrade } from './plan.utils';
import { DashboardWelcomeComponent } from './components/dashboard-welcome.component';
import { DashboardAnalyticsComponent } from './components/dashboard-analytics.component';
import { DashboardQrComponent } from './components/dashboard-qr.component';
import { IconComponent } from './components/icon.component';
import { MetricCardComponent } from './components/metric-card.component';
import { EnlaceFormComponent } from './components/enlace-form.component';
import { EnlacesTableComponent } from './components/enlaces-table.component';

@Component({
  selector: 'app-dashboard-page',
  imports: [
    QrFormComponent,
    DatePipe,
    DashboardQrComponent,
    DashboardWelcomeComponent,
    DashboardAnalyticsComponent,
    RouterLink,
    IconComponent,
    MetricCardComponent,
    EnlaceFormComponent,
    EnlacesTableComponent,
  ],
  templateUrl: './dashboard-page.component.html',
  styleUrl: './dashboard-page.component.scss',
})
export class DashboardPageComponent {
  readonly data = inject(DashboardService);
  readonly local = inject(DashboardLocalService);
  readonly enlacesPresentados = computed(() => this.data.enlaces().map(e => this.local.enlace(e)));
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly vista: string = inject(ActivatedRoute).snapshot.data['vista'] ?? 'resumen';
  readonly titulos: Record<string, string> = {
    resumen: 'Vista general',
    enlaces: 'Mis enlaces',
    estadisticas: 'Estadísticas',
    qr: 'Códigos QR',
  };
  readonly descripciones: Record<string, string> = {
    resumen: 'Una mirada a tus enlaces y a las conexiones que generan.',
    enlaces: 'Crea, encuentra y comparte tus enlaces desde un solo lugar.',
    estadisticas: 'Conoce cómo llegan las personas a tus enlaces.',
    qr: 'Tus conexiones del mundo físico al digital.',
  };
  readonly mostrarFormulario = signal(false);
  readonly mostrarFormularioQr = signal(false);
  readonly guardandoQr = signal(false);
  readonly errorQr = signal('');
  readonly exportando = signal(false);
  readonly guardando = signal(false);
  readonly eliminando = signal(false);
  readonly descargando = signal<number | null>(null);
  readonly errorFormulario = signal('');
  readonly mensaje = signal('');
  readonly busqueda = signal('');
  readonly filtroEstado = signal('TODOS');
  readonly filtroEtiqueta = signal('TODAS');
  readonly filtroCampana = signal('TODAS');
  readonly etiquetasFiltro = computed(() => {
    const opciones = new Map<number, { id: number; nombre: string }>();
    for (const enlace of this.data.enlaces()) {
      for (const etiqueta of this.local.datos().etiquetas[enlace.id] ?? []) opciones.set(etiqueta.id, etiqueta);
    }
    return [...opciones.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  });
  readonly campanasFiltro = computed(() => {
    const opciones = new Map<number, { id: number; nombre: string }>();
    for (const enlace of this.data.enlaces()) {
      const campana = this.local.datos().campanaEnlace[enlace.id];
      if (campana) opciones.set(campana.id, this.local.campana(campana));
    }
    return [...opciones.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  });
  readonly pagina = signal(1);
  readonly porPagina = 8;
  readonly mostrarUpgrade = mostrarUpgrade;
  readonly filtrados = computed(() => {
    const busqueda = this.busqueda().trim().toLocaleLowerCase();
    return this.enlacesPresentados()
      .filter(
        (e) =>
          (this.filtroEstado() === 'TODOS' || estadoActual(e) === this.filtroEstado()) &&
          (!this.data.esPremium() || (
            (this.filtroEtiqueta() === 'TODAS' || (this.local.datos().etiquetas[e.id] ?? []).some(t => String(t.id) === this.filtroEtiqueta())) &&
            (this.filtroCampana() === 'TODAS' || String(this.local.datos().campanaEnlace[e.id]?.id) === this.filtroCampana())
          )) &&
          [e.nombrePersonal, e.alias, e.urlCorta, e.urlOriginal, e.fuente].some((v) =>
            v?.toLocaleLowerCase().includes(busqueda),
          ),
      );
  });
  readonly paginas = computed(() =>
    Math.max(1, Math.ceil(this.filtrados().length / this.porPagina)),
  );
  readonly paginaActual = computed(() => Math.min(this.pagina(), this.paginas()));
  readonly visibles = computed(() =>
    this.vista === 'resumen'
      ? this.enlacesPresentados().slice(0, 5)
      : this.filtrados().slice(
          (this.paginaActual() - 1) * this.porPagina,
          this.paginaActual() * this.porPagina,
        ),
  );
  buscar(event: Event): void {
    this.busqueda.set((event.target as HTMLInputElement).value);
    this.pagina.set(1);
  }
  filtrar(event: Event): void {
    this.filtroEstado.set((event.target as HTMLSelectElement).value);
    this.pagina.set(1);
  }
  filtrarOrganizacion(event: Event, tipo: 'etiqueta' | 'campana'): void {
    if (!this.data.esPremium()) return;
    const valor = (event.target as HTMLSelectElement).value;
    (tipo === 'etiqueta' ? this.filtroEtiqueta : this.filtroCampana).set(valor);
    this.pagina.set(1);
  }
  limpiarFiltros(): void {
    this.busqueda.set(''); this.filtroEstado.set('TODOS');
    this.filtroEtiqueta.set('TODAS'); this.filtroCampana.set('TODAS'); this.pagina.set(1);
  }
  volverLogin(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
  crear(data: CrearEnlace): void {
    if (this.guardando() || !this.data.puedeCrear()) return;
    this.guardando.set(true);
    this.errorFormulario.set('');
    this.data
      .crear(data)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.guardando.set(false)),
      )
      .subscribe({
        next: () => {
          this.mostrarFormulario.set(false);
          this.mensaje.set('Tu enlace está listo para compartir.');
          this.data.cargar();
        },
        error: (err) =>
          this.errorFormulario.set(
            extraerMensajeError(err, 'No pudimos crear el enlace. Inténtalo de nuevo.'),
          ),
      });
  }
  crearQr(data: CrearQr): void {
    if (data.tipo === 'ENLACE' && !this.data.esPremium()) {
      mostrarUpgrade('El QR de enlace propio');
      return;
    }
    if (this.guardandoQr() || !this.data.puedeCrear()) return;
    this.guardandoQr.set(true);
    this.errorQr.set('');
    this.data
      .crearQr(data)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.guardandoQr.set(false)),
      )
      .subscribe({
        next: () => {
          this.mostrarFormularioQr.set(false);
          this.mensaje.set('Código QR generado.');
          this.data.cargar();
        },
        error: (err) =>
          this.errorQr.set(
            extraerMensajeError(err, 'No pudimos generar el QR. Comprueba el cupo y tu plan.'),
          ),
      });
  }
  exportar(): void {
    if (!this.data.esPremium()) {
      mostrarUpgrade('La exportación a Excel');
      return;
    }
    if (this.exportando()) return;
    this.exportando.set(true);
    this.data
      .exportarExcel()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.exportando.set(false)),
      )
      .subscribe({
        next: (archivo) => {
          descargarArchivo(archivo, 'clink-enlaces.xlsx');
          this.mensaje.set('Descarga de Excel iniciada.');
        },
        error: (err) =>
          this.mensaje.set(extraerMensajeError(err, 'No pudimos exportar el reporte.')),
      });
  }
  async editarEnlace(enlace: Enlace): Promise<void> {
    if (!this.data.perfil()?.activo || this.eliminando()) return;
    const campos = [{ clave: 'nombrePersonal', titulo: 'Nombre del enlace', valor: enlace.nombrePersonal ?? '' }];
    campos.push({ clave: 'fuente', titulo: 'Canal', valor: enlace.fuente ?? '' });
    const valor = await editarPresentacion('Editar enlace · ' + (this.data.esPremium() ? 'Premium' : 'Free'), campos);
    if (!valor || this.destroyRef.destroyed || !this.data.perfil()?.activo) return;
    if (!this.data.enlaces().some(e => e.id === enlace.id)) { this.mensaje.set('El enlace ya no está disponible.'); return; }
    try {
      this.local.editarEnlace(enlace.id, { nombrePersonal: valor['nombrePersonal'] || null,
        fuente: valor['fuente'] || null });
      this.mensaje.set('Edición guardada solo en este navegador. No modifica el enlace del servidor ni el Excel.');
    } catch { this.mensaje.set('No se pudo guardar la edición local. Comprueba el almacenamiento del navegador.'); }
  }
  async eliminar(enlace: Enlace): Promise<void> {
    if (this.eliminando()) return;
    this.eliminando.set(true);
    const resultado = await Swal.fire({
      icon: 'warning',
      title: '¿Eliminar este enlace?',
      text: enlace.nombrePersonal || enlace.urlCorta,
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#b2435a',
    });
    if (this.destroyRef.destroyed) return;
    if (!resultado.isConfirmed) {
      this.eliminando.set(false);
      return;
    }
    this.data
      .eliminar(enlace.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.eliminando.set(false)),
      )
      .subscribe({
        next: () => {
          this.mensaje.set('Enlace eliminado. Tu cupo se ha actualizado.');
          this.data.cargar();
        },
        error: (err) =>
          this.mensaje.set(
            extraerMensajeError(err, 'No pudimos eliminar el enlace. Inténtalo de nuevo.'),
          ),
      });
  }
  async copiar(enlace: Enlace): Promise<void> {
    try {
      await navigator.clipboard.writeText(enlace.urlCorta);
      this.mensaje.set('Enlace copiado al portapapeles.');
    } catch {
      this.mensaje.set(
        'No se pudo copiar. Selecciona la dirección del enlace y cópiala manualmente.',
      );
    }
  }
  descargar(qr: CodigoQr): void {
    if (this.descargando() !== null) return;
    this.descargando.set(qr.id);
    this.data
      .descargarQr(qr.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.descargando.set(null)),
      )
      .subscribe({
        next: (archivo) => {
          descargarArchivo(archivo, `clink-qr-${qr.codigo}.png`);
          this.mensaje.set('Descarga del QR iniciada.');
        },
        error: (err) => this.mensaje.set(extraerMensajeError(err, 'No pudimos descargar el QR.')),
      });
  }
}
