import { Component, DestroyRef, ElementRef, OnInit, computed, effect, inject, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import Swal from 'sweetalert2';
import { AuthService } from '../../core/services/auth.service';
import { Usuario } from '../../core/models/usuario.model';
import { IconComponent } from '../dashboard/components/icon.component';
import { MetricCardComponent } from '../dashboard/components/metric-card.component';
import { AdminService } from './admin.service';
import { PLANES_ADMIN } from './admin-plan.config';

@Component({
  selector: 'app-admin',
  imports: [DatePipe, ReactiveFormsModule, RouterLink, IconComponent, MetricCardComponent],
  providers: [AdminService], templateUrl: './admin.component.html', styleUrl: './admin.component.scss'
})
export class AdminComponent implements OnInit {
  readonly data = inject(AdminService);
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly planes = PLANES_ADMIN;
  readonly planDialog = viewChild<ElementRef<HTMLDialogElement>>('planDialog');
  readonly menuAbierto = signal(false);
  readonly busqueda = signal('');
  readonly filtroPlan = signal('TODOS');
  readonly filtroEstado = signal('TODOS');
  readonly pagina = signal(1);
  readonly porPagina = 10;
  readonly seleccionadoId = signal<number | null>(null);
  readonly seleccionado = computed(() => this.data.usuarios().find(u => u.id === this.seleccionadoId()) ?? null);
  readonly confirmando = signal(false);
  readonly bloqueado = computed(() => this.confirmando() || this.data.ocupado() !== null);
  readonly mensaje = signal('');
  readonly nombreAdmin = computed(() => this.data.usuarios().find(u => u.id === this.auth.getUsuarioId())?.nombre ?? 'Administrador');
  readonly form = inject(FormBuilder).group({ planId: [null as number | null, Validators.required] });
  readonly filtrados = computed(() => {
    const texto = this.busqueda().trim().toLocaleLowerCase();
    return this.data.usuarios().filter(u =>
      (!texto || `${u.nombre} ${u.email} ${u.id}`.toLocaleLowerCase().includes(texto)) &&
      (this.filtroPlan() === 'TODOS' || u.planNombre === this.filtroPlan()) &&
      (this.filtroEstado() === 'TODOS' || u.activo === (this.filtroEstado() === 'ACTIVO')));
  });
  readonly paginas = computed(() => Math.max(1, Math.ceil(this.filtrados().length / this.porPagina)));
  readonly paginaActual = computed(() => Math.min(this.pagina(), this.paginas()));
  readonly visibles = computed(() => this.filtrados().slice((this.paginaActual() - 1) * this.porPagina, this.paginaActual() * this.porPagina));

  constructor() {
    effect(() => {
      const dialog = this.planDialog()?.nativeElement;
      if (!dialog) return;
      if (this.seleccionado() && !this.data.accesoDenegado()) { if (!dialog.open) dialog.showModal?.(); }
      else if (dialog.open) dialog.close?.();
    });
    this.destroyRef.onDestroy(() => { if (this.confirmando()) Swal.close(); }); }
  ngOnInit(): void { this.data.cargar(); }
  buscar(event: Event): void { this.busqueda.set((event.target as HTMLInputElement).value); this.pagina.set(1); }
  filtrarPlan(event: Event): void { this.filtroPlan.set((event.target as HTMLSelectElement).value); this.pagina.set(1); }
  filtrarEstado(event: Event): void { this.filtroEstado.set((event.target as HTMLSelectElement).value); this.pagina.set(1); }
  limpiarFiltros(): void { this.busqueda.set(''); this.filtroPlan.set('TODOS'); this.filtroEstado.set('TODOS'); this.pagina.set(1); }
  abrirPlan(usuario: Usuario): void {
    if (this.bloqueado()) return;
    this.seleccionadoId.set(usuario.id);
    this.form.reset({ planId: this.planes.find(p => p.nombre === usuario.planNombre)?.id ?? null });
    this.mensaje.set('');
  }
  cancelarModal(event: Event): void { event.preventDefault(); this.cerrarPlan(); }
  cerrarPlan(): void { if (!this.bloqueado()) this.seleccionadoId.set(null); }
  async cambiarPlan(): Promise<void> {
    const usuario = this.seleccionado();
    const plan = this.planes.find(p => p.id === this.form.controls.planId.value);
    if (!usuario || this.bloqueado()) return;
    if (!plan || this.form.invalid) { this.form.markAllAsTouched(); return; }
    if (plan.nombre === usuario.planNombre) { this.mensaje.set('Selecciona un plan diferente al actual.'); return; }
    this.confirmando.set(true);
    try {
      const resultado = await Swal.fire({ target: this.planDialog()?.nativeElement ?? 'body', icon: 'question', title: '¿Cambiar el plan?',
        text: `${usuario.nombre} (${usuario.email}) pasará de ${usuario.planNombre} a ${plan.nombre}.`,
        showCancelButton: true, confirmButtonText: 'Sí, cambiar plan', cancelButtonText: 'Cancelar', confirmButtonColor: '#7154ce' });
      if (this.destroyRef.destroyed || !resultado.isConfirmed) return;
      this.data.cambiarPlan(usuario.id, plan.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: actualizado => { this.seleccionadoId.set(null); this.mensaje.set(`Plan de ${actualizado.nombre} actualizado a ${actualizado.planNombre}.`); },
        error: () => this.mensaje.set('')
      });
    } finally { this.confirmando.set(false); }
  }
  async cambiarEstado(usuario: Usuario): Promise<void> {
    if (this.bloqueado() || usuario.id === this.auth.getUsuarioId()) return;
    const accion = usuario.activo ? 'desactivar' : 'activar';
    this.confirmando.set(true);
    try {
      const resultado = await Swal.fire({ icon: usuario.activo ? 'warning' : 'question', title: `¿${usuario.activo ? 'Desactivar' : 'Activar'} esta cuenta?`,
        text: `${usuario.nombre} (${usuario.email}). ${usuario.activo ? 'La cuenta quedará inactiva.' : 'La cuenta volverá a estar activa.'}`,
        showCancelButton: true, confirmButtonText: `Sí, ${accion}`, cancelButtonText: 'Cancelar', confirmButtonColor: usuario.activo ? '#b2435a' : '#7154ce' });
      if (this.destroyRef.destroyed || !resultado.isConfirmed) return;
      this.data.cambiarEstado(usuario.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: actualizado => this.mensaje.set(`Cuenta de ${actualizado.nombre} ${actualizado.activo ? 'activada' : 'desactivada'}.`),
        error: () => this.mensaje.set('')
      });
    } finally { this.confirmando.set(false); }
  }
  logout(): void { this.auth.logout(); void this.router.navigate(['/login']); }
}
