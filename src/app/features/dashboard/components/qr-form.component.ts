import { Component, DestroyRef, inject, input, output } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CrearQr, Enlace, esUrlDeEnlacePropio } from '../dashboard.models';
import { mostrarUpgrade } from '../plan.utils';
import { urlHttp } from './enlace-form.component';
import { FormErrorComponent } from '../../../shared/components/form-error/form-error.component';

@Component({
  selector: 'app-qr-form', imports: [ReactiveFormsModule, FormErrorComponent],
  template: `
    <section class="qr-form" aria-labelledby="qr-form-title">
      <h2 id="qr-form-title">Crear código QR</h2>
      <form [formGroup]="form" (ngSubmit)="enviar()" novalidate>
        <label for="qr-tipo">Tipo de QR</label>
        <select id="qr-tipo" class="form-select" formControlName="tipo">
          <option value="INDEPENDIENTE">Independiente: URL externa</option>
          @if (esPremium()) { <option value="ENLACE">De un enlace propio</option> }
        </select>
        @if (!esPremium()) { <button type="button" class="lock" (click)="upgrade()">🔒 QR de enlace propio · Premium</button> }
        @if (form.controls.tipo.value === 'INDEPENDIENTE') {
          <label for="qr-url">URL externa de destino</label>
          <input id="qr-url" class="form-control" type="url" formControlName="urlDestino" placeholder="https://ejemplo.com" />
          <app-form-error [control]="form.controls.urlDestino" [reglas]="{ required: 'Ingresa la URL externa.', url: 'Usa una URL completa HTTP o HTTPS.', propio: 'Para esta URL utiliza QR de enlace propio (Premium).' }" />
          <p>El QR independiente consume un recurso de tu plan.</p>
        } @else {
          <label for="qr-enlace">Enlace propio activo</label>
          <select id="qr-enlace" class="form-select" formControlName="enlaceId"><option [ngValue]="null">Selecciona un enlace</option>@for (enlace of enlaces(); track enlace.id) { <option [ngValue]="enlace.id">{{ enlace.nombrePersonal || enlace.urlCorta }}</option> }</select>
          <app-form-error [control]="form.controls.enlaceId" [reglas]="{ required: 'Selecciona un enlace propio.' }" />
          <p>El QR de enlace propio es Premium y no consume cupo independiente.</p>
        }
        @if (error()) { <p class="text-danger" role="alert">{{ error() }}</p> }
        <footer><button type="button" class="btn btn-outline-secondary" [disabled]="guardando()" (click)="cancelar.emit()">Cancelar</button><button class="btn btn-primary" type="submit" [disabled]="guardando() || !permitido()">{{ guardando() ? 'Generando…' : 'Generar QR' }}</button></footer>
      </form>
    </section>`,
  styles: `.qr-form { background:white; border:1px solid #e4def4; border-radius:12px; padding:24px; margin-bottom:24px; } h2 { font-size:18px; } label { display:block; font-size:13px; margin:16px 0 7px; } input,select { font-size:13px; } p { font-size:12px; color:#73788c; margin-top:10px; } footer { display:flex; gap:10px; justify-content:flex-end; margin-top:20px; } .lock { border:0; background:#f1ecfa; color:#7154ce; padding:9px; margin-top:12px; border-radius:6px; font-size:12px; }`
})
export class QrFormComponent {
  readonly esPremium = input(false);
  readonly permitido = input(false);
  readonly enlaces = input<Enlace[]>([]);
  readonly guardando = input(false);
  readonly error = input('');
  readonly guardar = output<CrearQr>();
  readonly cancelar = output<void>();
  readonly form = inject(FormBuilder).nonNullable.group({
    tipo: ['INDEPENDIENTE' as CrearQr['tipo']],
    urlDestino: ['', [Validators.required, urlHttp]],
    enlaceId: [null as number | null]
  });
  constructor() {
    this.form.controls.tipo.valueChanges.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(tipo => {
      this.form.controls.urlDestino.setValidators(tipo === 'INDEPENDIENTE' ? [Validators.required, urlHttp] : []);
      this.form.controls.enlaceId.setValidators(tipo === 'ENLACE' ? [Validators.required] : []);
      this.form.controls.urlDestino.updateValueAndValidity({ emitEvent: false });
      this.form.controls.enlaceId.updateValueAndValidity({ emitEvent: false });
    });
  }
  upgrade(): void { mostrarUpgrade('El QR de enlace propio'); }
  enviar(): void {
    if (this.guardando()) return;
    const valor = this.form.getRawValue();
    if (valor.tipo === 'ENLACE' && !this.esPremium()) { this.upgrade(); return; }
    if (!this.permitido()) return;
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    if (valor.tipo === 'ENLACE') {
      if (!this.enlaces().some(e => e.id === valor.enlaceId)) { this.form.controls.enlaceId.setErrors({ required: true }); this.form.markAllAsTouched(); return; }
      this.guardar.emit({ tipo: 'ENLACE', enlaceId: valor.enlaceId! });
    } else {
      if (esUrlDeEnlacePropio(valor.urlDestino, this.enlaces())) {
        if (!this.esPremium()) this.upgrade();
        this.form.controls.urlDestino.setErrors({ propio: true }); this.form.markAllAsTouched(); return;
      }
      this.guardar.emit({ tipo: 'INDEPENDIENTE', urlDestino: valor.urlDestino.trim() });
    }
  }
}
