import { environment } from '../../../environments/environment';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import Swal from 'sweetalert2';
import { DashboardLocalService } from './dashboard-local.service';
import { DashboardService } from './dashboard.service';
import { Usuario } from '../../core/models/usuario.model';
import { CodigoQr, Enlace } from './dashboard.models';
import { OrganizacionComponent } from './components/organizacion.component';
import { QrFormComponent } from './components/qr-form.component';
import { DashboardPageComponent } from './dashboard-page.component';

const api = `${environment.apiUrl}/api/v1`;
const free: Usuario = { id: 1, nombre: 'Demo', email: 'demo@example.com', rol: 'CLIENTE', activo: true, planNombre: 'Plan Gratuito', limiteRecursos: 10, recursosUsados: 999 };
const premium: Usuario = { ...free, planNombre: 'Plan Premium', limiteRecursos: 999999 };
const enlace: Enlace = { id: 1, codigo: 'abc', alias: null, nombrePersonal: 'Prueba', urlOriginal: 'https://example.com', urlCorta: 'https://clink.pe/abc', fuente: null, clicsTotal: 0, clicsMovil: 0, clicsDesktop: 0, fechaExpiracion: null, fechaCreacion: '2026-12-01T10:00:00', estado: 'ACTIVO' };
const qr: CodigoQr = { id: 1, codigo: 'qr', tipo: 'INDEPENDIENTE', urlDestino: 'https://example.com', imagenBase64: '', activo: true, clicsTotal: 0, fechaCreacion: '2026-12-01T10:00:00' };

describe('Planes Free y Premium', () => {
  let data: DashboardService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [DashboardLocalService, DashboardService, provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: ActivatedRoute, useValue: { snapshot: { data: { tipo: 'etiquetas', vista: 'enlaces' } } } }] });
    data = TestBed.inject(DashboardService); http = TestBed.inject(HttpTestingController); data.perfil.set(free);
  });
  afterEach(() => { try { http.verify(); } finally { TestBed.resetTestingModule(); vi.restoreAllMocks(); } });
  function rechazada(operacion: ReturnType<typeof data.exportarExcel>): void {
    const error = vi.fn(); operacion.subscribe({ error }); expect(error).toHaveBeenCalledOnce();
  }
  it('cuenta solo enlaces activos no vencidos y QR independientes activos', () => {
    data.enlaces.set([enlace, { ...enlace, id: 2, estado: 'INACTIVO' }, { ...enlace, id: 3, estado: 'ELIMINADO' }, { ...enlace, id: 4, estado: 'EXPIRADO' }, { ...enlace, id: 5, fechaExpiracion: '2020-01-01T00:00:00' }]);
    data.qrs.set([qr, { ...qr, id: 2, tipo: 'ENLACE' }, { ...qr, id: 3, activo: false }]);
    expect(data.usados()).toBe(2); expect(data.activos()).toBe(1);
    expect(data.puedeCrear()).toBe(true);
  });
  it('bloquea la creación de enlace y QR al alcanzar diez recursos mixtos', () => {
    data.enlaces.set(Array.from({ length: 9 }, (_, id) => ({ ...enlace, id })));
    data.qrs.set([qr]); expect(data.limiteAlcanzado()).toBe(true);
    const error = vi.fn();
    data.crear({ urlOriginal: enlace.urlOriginal }).subscribe({ error });
    data.crearQr({ tipo: 'INDEPENDIENTE', urlDestino: 'https://example.com' }).subscribe({ error });
    expect(error).toHaveBeenCalledTimes(2); http.expectNone(() => true);
  });
  it('Premium no tiene límite funcional aunque el límite devuelto sea pequeño', () => {
    data.perfil.set({ ...premium, limiteRecursos: 1 });
    data.enlaces.set([enlace, { ...enlace, id: 2 }]);
    expect(data.esPremium()).toBe(true); expect(data.limiteAlcanzado()).toBe(false); expect(data.puedeCrear()).toBe(true);
  });
  it('un plan Free nunca utiliza un límite superior a diez', () => {
    data.perfil.set({ ...free, limiteRecursos: 999999 }); expect(data.limite()).toBe(10);
  });
  it('Free crea un QR independiente y actualiza su consumo con la respuesta', () => {
    data.crearQr({ tipo: 'INDEPENDIENTE', urlDestino: 'https://example.com' }).subscribe();
    const req = http.expectOne(`${api}/qr`); expect(req.request.body.tipo).toBe('INDEPENDIENTE'); req.flush(qr);
    expect(data.usados()).toBe(1);
  });
  it('bloquea QR de enlace propio en Free, incluso si se invoca el servicio directamente', () => {
    const error = vi.fn(); data.crearQr({ tipo: 'ENLACE', enlaceId: 1 }).subscribe({ error });
    expect(error).toHaveBeenCalledOnce(); http.expectNone(`${api}/qr`);
  });
  it('no permite convertir un enlace propio en QR independiente para evitar la restricción', () => {
    data.enlaces.set([enlace]); const error = vi.fn();
    data.crearQr({ tipo: 'INDEPENDIENTE', urlDestino: `${enlace.urlCorta}/?origen=qr` }).subscribe({ error });
    expect(error).toHaveBeenCalledOnce(); http.expectNone(`${api}/qr`);
  });
  it('Premium crea QR de un enlace activo propio sin consumir cupo independiente', () => {
    data.perfil.set(premium); data.enlaces.set([enlace]);
    data.crearQr({ tipo: 'ENLACE', enlaceId: 1 }).subscribe();
    http.expectOne(`${api}/qr`).flush({ ...qr, tipo: 'ENLACE' });
    expect(data.usados()).toBe(1);
  });
  it('no permite seleccionar un enlace ajeno o inactivo para crear QR', () => {
    data.perfil.set(premium); data.enlaces.set([{ ...enlace, estado: 'INACTIVO' }]); const error = vi.fn();
    data.crearQr({ tipo: 'ENLACE', enlaceId: 1 }).subscribe({ error });
    data.crearQr({ tipo: 'ENLACE', enlaceId: 999 }).subscribe({ error });
    expect(error).toHaveBeenCalledTimes(2); http.expectNone(() => true);
  });
  it('Free no consulta ni modifica etiquetas, campañas ni exportación', () => {
    const error = vi.fn();
    data.listarEtiquetas().subscribe({ error }); data.crearEtiqueta('Demo', '#7154ce').subscribe({ error });
    data.asignarEtiqueta(1, 1).subscribe({ error }); data.listarCampanas().subscribe({ error });
    data.crearCampana({ nombre: 'Demo' }).subscribe({ error }); data.asignarCampana(1, 1).subscribe({ error });
    data.exportarExcel().subscribe({ error });
    expect(error).toHaveBeenCalledTimes(7); http.expectNone(() => true);
  });
  it('revisa el plan al suscribirse y rechaza operaciones tras un downgrade', () => {
    data.perfil.set(premium); const operacion = data.exportarExcel(); data.perfil.set(free);
    rechazada(operacion); http.expectNone(`${api}/reportes/excel`);
  });
  it('Premium exporta un archivo binario, con el rol CLIENTE', () => {
    data.perfil.set(premium); data.exportarExcel().subscribe();
    const req = http.expectOne(`${api}/reportes/excel`); expect(req.request.responseType).toBe('blob'); req.flush(new Blob());
    expect(data.perfil()?.rol).toBe('CLIENTE');
  });
  it('la entrada directa a etiquetas en Free muestra el bloqueo sin consultar el endpoint', () => {
    const fixture = TestBed.createComponent(OrganizacionComponent); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('exclusiva del plan Premium'); http.expectNone(`${api}/etiquetas`);
  });
  it('la vista Premium carga las etiquetas y oculta su lista cuando el plan cambia a Free', () => {
    data.perfil.set(premium); const fixture = TestBed.createComponent(OrganizacionComponent); fixture.detectChanges();
    http.expectOne(`${api}/etiquetas`).flush([{ id: 1, nombre: 'Lanzamiento', color: '#7154ce', fechaCreacion: '2026-12-01T10:00:00' }]); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Lanzamiento');
    data.perfil.set(free); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Lanzamiento');
    expect(fixture.nativeElement.textContent).toContain('exclusiva del plan Premium');
  });
  it('el formulario Free solo ofrece QR independiente y comunica el bloqueo de enlace propio', () => {
    const alert = vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: false, isDenied: false, isDismissed: true });
    const fixture = TestBed.createComponent(QrFormComponent); fixture.componentRef.setInput('permitido', true); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('option[value="ENLACE"]')).toBeNull();
    const emit = vi.fn(); fixture.componentInstance.guardar.subscribe(emit);
    fixture.componentInstance.form.controls.tipo.setValue('ENLACE'); fixture.componentInstance.enviar();
    expect(alert).toHaveBeenCalled(); expect(emit).not.toHaveBeenCalled();
  });
  it('muestra Exportar Excel solamente para Premium y respeta el estado expirado', () => {
    data.enlaces.set([{ ...enlace, fechaExpiracion: '2020-01-01T00:00:00' }]);
    const fixture = TestBed.createComponent(DashboardPageComponent); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Exportar Excel');
    expect(fixture.nativeElement.textContent).toContain('Expirado');
    data.perfil.set(premium); fixture.detectChanges(); expect(fixture.nativeElement.textContent).toContain('Exportar Excel');
  });
});
