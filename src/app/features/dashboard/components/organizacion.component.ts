import { Component, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, finalize } from 'rxjs';
import { DashboardService } from '../dashboard.service';
import { extraerMensajeError } from '../../../core/models/api-error.model';
import { mostrarUpgrade } from '../plan.utils';
import { FormErrorComponent } from '../../../shared/components/form-error/form-error.component';

interface OrganizacionItem {
  id: number;
  nombre: string;
  color?: string | null;
  descripcion?: string | null;
  fechaInicio?: string | null;
  fechaFin?: string | null;
}

@Component({
  selector: 'app-organizacion', imports: [ReactiveFormsModule, FormErrorComponent],
  templateUrl: './organizacion.component.html', styleUrl: './organizacion.component.scss'
})
export class OrganizacionComponent {
  readonly data = inject(DashboardService);
  private readonly destroyRef = inject(DestroyRef);
  readonly esEtiqueta = inject(ActivatedRoute).snapshot.data['tipo'] === 'etiquetas';
  readonly titulo = this.esEtiqueta ? 'Etiquetas' : 'Campañas';
  readonly singular = this.esEtiqueta ? 'etiqueta' : 'campaña';
  readonly items = signal<OrganizacionItem[]>([]);
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly asignando = signal(false);
  readonly error = signal('');
  readonly mensaje = signal('');
  private readonly recarga = signal(0);
  readonly reglas = { required: 'Ingresa un nombre.', maxlength: 'Máximo 100 caracteres.' };
  readonly form = inject(FormBuilder).nonNullable.group({
    nombre: ['', [Validators.required, Validators.maxLength(100)]],
    color: ['#7154ce', Validators.pattern(/^#[0-9a-fA-F]{6}$/)],
    descripcion: ['', Validators.maxLength(255)],
    fechaInicio: [''], fechaFin: ['']
  });
  readonly asignacion = inject(FormBuilder).group({
    recursoId: [null as number | null, Validators.required],
    enlaceId: [null as number | null, Validators.required]
  });

  constructor() {
    effect(onCleanup => {
      const permitido = this.data.esPremium();
      this.recarga();
      untracked(() => {
        if (!permitido) { this.items.set([]); this.error.set(''); return; }
        this.cargando.set(true); this.error.set('');
        const consulta: Observable<OrganizacionItem[]> = this.esEtiqueta ? this.data.listarEtiquetas() : this.data.listarCampanas();
        const sub = consulta.pipe(finalize(() => this.cargando.set(false))).subscribe({
          next: items => this.items.set(items),
          error: err => this.error.set(extraerMensajeError(err, `No pudimos cargar las ${this.titulo.toLowerCase()}.`))
        });
        onCleanup(() => sub.unsubscribe());
      });
    });
  }
  actualizar(): void { this.recarga.update(n => n + 1); }
  upgrade(): void { mostrarUpgrade(this.titulo); }
  guardar(): void {
    if (!this.data.esPremium()) { this.upgrade(); return; }
    if (this.guardando()) return;
    const valor = this.form.getRawValue();
    if (!valor.nombre.trim()) this.form.controls.nombre.setErrors({ required: true });
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    if (!this.esEtiqueta && valor.fechaInicio && valor.fechaFin && valor.fechaFin < valor.fechaInicio) {
      this.error.set('La fecha de fin no puede ser anterior a la fecha de inicio.'); return;
    }
    this.guardando.set(true); this.error.set(''); this.mensaje.set('');
    const operacion: Observable<OrganizacionItem> = this.esEtiqueta
      ? this.data.crearEtiqueta(valor.nombre.trim(), valor.color)
      : this.data.crearCampana({ nombre: valor.nombre.trim(), descripcion: valor.descripcion.trim() || undefined, fechaInicio: valor.fechaInicio || undefined, fechaFin: valor.fechaFin || undefined });
    operacion.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.guardando.set(false))).subscribe({
      next: () => { this.form.reset({ nombre: '', color: '#7154ce', descripcion: '', fechaInicio: '', fechaFin: '' }); this.mensaje.set(`${this.titulo}: registro creado.`); this.actualizar(); },
      error: err => this.error.set(extraerMensajeError(err, `No pudimos crear la ${this.singular}.`))
    });
  }
  asignar(): void {
    if (!this.data.esPremium()) { this.upgrade(); return; }
    if (this.asignando()) return;
    if (this.asignacion.invalid) { this.asignacion.markAllAsTouched(); return; }
    const { recursoId, enlaceId } = this.asignacion.getRawValue();
    if (!this.items().some(i => i.id === recursoId) || !this.data.enlacesActivos().some(e => e.id === enlaceId)) {
      this.error.set('Selecciona un registro y un enlace propio activo.'); return;
    }
    this.asignando.set(true); this.error.set(''); this.mensaje.set('');
    const operacion = this.esEtiqueta ? this.data.asignarEtiqueta(enlaceId!, recursoId!) : this.data.asignarCampana(enlaceId!, recursoId!);
    operacion.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.asignando.set(false))).subscribe({
      next: () => { this.mensaje.set(`${this.titulo}: asignación al enlace guardada.`); this.asignacion.reset(); },
      error: err => this.error.set(extraerMensajeError(err, `No pudimos asignar la ${this.singular}.`))
    });
  }
}
