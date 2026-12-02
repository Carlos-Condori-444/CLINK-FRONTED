import { environment } from '../../../environments/environment';
import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { vi } from 'vitest';
import Swal from 'sweetalert2';
import { AdminComponent } from './admin.component';
import { AdminService } from './admin.service';
import { AuthService } from '../../core/services/auth.service';
import { StorageService } from '../../core/services/storage.service';
import { adminGuard } from '../../core/guards/admin.guard';
import { publicGuard } from '../../core/guards/public.guard';
import { errorInterceptor } from '../../core/interceptors/error.interceptor';
import { Usuario } from '../../core/models/usuario.model';
import { LoginComponent } from '../auth/login/login.component';

const api = `${environment.apiUrl}/api/v1/admin/usuarios`;
const admin: Usuario = {
  id: 1,
  nombre: 'Admin CLINK',
  email: 'admin@example.com',
  rol: 'ADMIN',
  activo: true,
  planNombre: 'Plan Gratuito',
  limiteRecursos: 10,
  recursosUsados: 0,
};
const ana: Usuario = {
  ...admin,
  id: 2,
  nombre: 'Ana',
  email: 'ana@example.com',
  rol: 'CLIENTE',
  recursosUsados: 3,
};
const luis: Usuario = {
  ...ana,
  id: 3,
  nombre: 'Luis',
  email: 'luis@example.com',
  activo: false,
  planNombre: 'Plan Premium',
  limiteRecursos: 999999,
};
const usuarios = [admin, ana, luis];
const route = {} as ActivatedRouteSnapshot;
const state = {} as RouterStateSnapshot;
function token(rol: string, exp = Math.floor(Date.now() / 1000) + 3600): string {
  return `e30.${btoa(JSON.stringify({ rol, exp })).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')}.firma-de-prueba`;
}
function configurar(): void {
  TestBed.configureTestingModule({
    providers: [
      AdminService,
      provideRouter([]),
      provideHttpClient(withInterceptors([errorInterceptor])),
      provideHttpClientTesting(),
    ],
  });
  const storage = TestBed.inject(StorageService);
  storage.set('token', token('ADMIN'));
  storage.set('usuarioId', '1');
  vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
}
function limpiar(): void {
  try {
    TestBed.inject(HttpTestingController).verify();
  } finally {
    TestBed.inject(AuthService).logout();
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  }
}

describe('Administración: navegación por rol', () => {
  beforeEach(configurar);
  afterEach(limpiar);
  function ejecutarGuard() {
    return TestBed.runInInjectionContext(() => adminGuard(route, state));
  }
  it('permite acceder a un ADMIN con sesión e identificador', () => {
    expect(ejecutarGuard()).toBe(true);
  });
  it('redirige al login sin sesión y elimina el identificador anterior', () => {
    TestBed.inject(StorageService).remove('token');
    expect((ejecutarGuard() as UrlTree).toString()).toBe('/login');
    expect(TestBed.inject(StorageService).get('usuarioId')).toBeNull();
  });
  it('redirige al dashboard a un CLIENTE aunque tenga plan Premium', () => {
    TestBed.inject(StorageService).set('token', token('CLIENTE'));
    expect((ejecutarGuard() as UrlTree).toString()).toBe('/dashboard');
  });
  it('rechaza tokens vencidos, malformados o con un rol desconocido', () => {
    const storage = TestBed.inject(StorageService);
    for (const valor of [token('ADMIN', 1), 'token-invalido', token('PREMIUM')]) {
      storage.set('token', valor);
      storage.set('usuarioId', '1');
      expect((ejecutarGuard() as UrlTree).toString()).toBe('/login');
    }
  });
  it('redirige un ADMIN autenticado fuera del login a /admin', () => {
    const destino = TestBed.runInInjectionContext(() => publicGuard(route, state));
    expect((destino as UrlTree).toString()).toBe('/admin');
  });
  it.each(['ADMIN', 'CLIENTE'] as const)('el login dirige el rol %s a su página', (rol) => {
    vi.spyOn(Swal, 'fire').mockResolvedValue({
      isConfirmed: false,
      isDenied: false,
      isDismissed: true,
    });
    const componente = TestBed.createComponent(LoginComponent).componentInstance;
    componente.form.setValue({ email: 'demo@example.com', password: 'Ejemplo123' });
    componente.onSubmit();
    TestBed.inject(HttpTestingController)
      .expectOne(`${environment.apiUrl}/api/v1/auth/login`)
      .flush({
        token: token(rol),
        tipo: 'Bearer',
        usuarioId: 1,
        nombre: 'Demo',
        email: 'demo@example.com',
        rol,
      });
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith([
      rol === 'ADMIN' ? '/admin' : '/dashboard',
    ]);
  });
});

describe('Administración: API y actualización de usuarios', () => {
  let data: AdminService;
  let http: HttpTestingController;
  beforeEach(() => {
    configurar();
    data = TestBed.inject(AdminService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(limpiar);
  function cargar(): void {
    data.cargar();
    http.expectOne(api).flush(usuarios);
  }
  it('carga las cuentas y calcula métricas sin convertir Premium en un rol', () => {
    cargar();
    expect(data.usuarios()).toHaveLength(3);
    expect(data.activos()).toBe(2);
    expect(data.premium()).toBe(1);
    expect(data.administradores()).toBe(1);
    expect(data.cargado()).toBe(true);
  });
  it('impide que un CLIENTE consulte el endpoint desde el servicio', () => {
    TestBed.inject(StorageService).set('token', token('CLIENTE'));
    data.cargar();
    expect(data.accesoDenegado()).toBe(true);
    http.expectNone(api);
  });
  it('no duplica consultas de listado', () => {
    data.cargar();
    data.cargar();
    http.expectOne(api).flush([]);
  });
  it('cambia el plan por PUT y actualiza la fila solo después de la respuesta', () => {
    cargar();
    data.cambiarPlan(2, 2).subscribe();
    const req = http.expectOne(`${api}/2/plan`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ planId: 2 });
    expect(data.usuarios().find((u) => u.id === 2)?.planNombre).toBe('Plan Gratuito');
    expect(data.ocupado()).toBe(2);
    req.flush({ ...ana, planNombre: 'Plan Premium', limiteRecursos: 999999 });
    expect(data.premium()).toBe(2);
    expect(data.ocupado()).toBeNull();
  });
  it('alterna el estado una sola vez y usa el estado confirmado por la API', () => {
    cargar();
    data.cambiarEstado(2).subscribe();
    const req = http.expectOne(`${api}/2/estado`);
    expect(req.request.method).toBe('PUT');
    expect(data.activos()).toBe(2);
    req.flush({ ...ana, activo: false });
    expect(data.activos()).toBe(1);
  });
  it('no envía cambios para desactivar la propia cuenta ni planes desconocidos', () => {
    cargar();
    const error = vi.fn();
    data.cambiarEstado(1).subscribe({ error });
    data.cambiarPlan(2, 999).subscribe({ error });
    expect(error).toHaveBeenCalledTimes(2);
    http.expectNone((req) => req.method === 'PUT');
    expect(data.ocupado()).toBeNull();
  });
  it('rechaza una segunda escritura mientras la primera está pendiente', () => {
    cargar();
    data.cambiarEstado(2).subscribe();
    const error = vi.fn();
    data.cambiarEstado(3).subscribe({ error });
    expect(error).toHaveBeenCalledOnce();
    http.expectNone(`${api}/3/estado`);
    http.expectOne(`${api}/2/estado`).flush({ ...ana, activo: false });
  });
  it('cancela una consulta antigua para que no sobrescriba un cambio confirmado', () => {
    cargar();
    data.cargar();
    const antigua = http.expectOne(api);
    data.cambiarPlan(2, 2).subscribe();
    expect(antigua.cancelled).toBe(true);
    http.expectOne(`${api}/2/plan`).flush({ ...ana, planNombre: 'Plan Premium' });
    expect(data.premium()).toBe(2);
  });
  it('si falla una escritura conserva la fila anterior y muestra el error', () => {
    cargar();
    data.cambiarEstado(2).subscribe({ error: () => {} });
    http
      .expectOne(`${api}/2/estado`)
      .flush({ mensaje: 'No se pudo guardar' }, { status: 400, statusText: 'Bad Request' });
    expect(data.usuarios().find((u) => u.id === 2)?.activo).toBe(true);
    expect(data.error()).toBe('No se pudo guardar');
    expect(data.ocupado()).toBeNull();
  });
  it('un fallo de actualización conserva los últimos usuarios y permite reintentar', () => {
    cargar();
    data.cargar();
    http.expectOne(api).flush({}, { status: 500, statusText: 'Error' });
    expect(data.usuarios()).toHaveLength(3);
    expect(data.error()).toBeTruthy();
    data.cargar();
    http.expectOne(api).flush([]);
    expect(data.error()).toBe('');
    expect(data.usuarios()).toHaveLength(0);
  });
  it('un 403 del servidor borra los datos administrativos y conserva la sesión', () => {
    cargar();
    data.cargar();
    http.expectOne(api).flush({}, { status: 403, statusText: 'Forbidden' });
    expect(data.accesoDenegado()).toBe(true);
    expect(data.usuarios()).toHaveLength(0);
    expect(TestBed.inject(StorageService).get('token')).toBeTruthy();
    expect(TestBed.inject(Router).navigate).not.toHaveBeenCalled();
  });
  it('un 401 elimina token e identificador y redirige al login', () => {
    data.cargar();
    http.expectOne(api).flush({}, { status: 401, statusText: 'Unauthorized' });
    const storage = TestBed.inject(StorageService);
    expect(storage.get('token')).toBeNull();
    expect(storage.get('usuarioId')).toBeNull();
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/login']);
  });
});

describe('Administración: formularios y acciones de pantalla', () => {
  beforeEach(configurar);
  afterEach(limpiar);
  function pantalla(lista = usuarios) {
    const fixture = TestBed.createComponent(AdminComponent);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne(api).flush(lista);
    fixture.detectChanges();
    return fixture;
  }
  it('busca, filtra y pagina la lista sin modificar los datos originales', () => {
    const lista = Array.from({ length: 23 }, (_, i) => ({
      ...ana,
      id: i + 10,
      nombre: `Persona ${i}`,
      email: `persona${i}@example.com`,
      activo: i % 2 === 0,
    }));
    const fixture = pantalla(lista);
    const c = fixture.componentInstance;
    expect(c.visibles()).toHaveLength(10);
    c.pagina.set(3);
    expect(c.visibles()).toHaveLength(3);
    c.busqueda.set('persona22@example.com');
    expect(c.filtrados()).toHaveLength(1);
    expect(c.paginaActual()).toBe(1);
    c.busqueda.set('');
    c.filtroEstado.set('INACTIVO');
    expect(c.filtrados()).toHaveLength(11);
    expect(c.data.usuarios()).toHaveLength(23);
  });
  it('cancelar la confirmación de plan no envía ninguna escritura', async () => {
    vi.spyOn(Swal, 'fire').mockResolvedValue({
      isConfirmed: false,
      isDenied: false,
      isDismissed: true,
    });
    const c = pantalla().componentInstance;
    c.abrirPlan(ana);
    c.form.controls.planId.setValue(2);
    await c.cambiarPlan();
    TestBed.inject(HttpTestingController).expectNone((req) => req.method === 'PUT');
    expect(c.confirmando()).toBe(false);
  });
  it('confirmar un cambio actualiza la fila y cierra el formulario', async () => {
    vi.spyOn(Swal, 'fire').mockResolvedValue({
      isConfirmed: true,
      isDenied: false,
      isDismissed: false,
    });
    const c = pantalla().componentInstance;
    c.abrirPlan(ana);
    c.form.controls.planId.setValue(2);
    await c.cambiarPlan();
    TestBed.inject(HttpTestingController)
      .expectOne(`${api}/2/plan`)
      .flush({ ...ana, planNombre: 'Plan Premium' });
    expect(c.seleccionado()).toBeNull();
    expect(c.mensaje()).toContain('actualizado a Plan Premium');
  });
  it('el mismo plan no abre confirmación ni envía PUT', async () => {
    const alert = vi.spyOn(Swal, 'fire');
    const c = pantalla().componentInstance;
    c.abrirPlan(ana);
    await c.cambiarPlan();
    expect(alert).not.toHaveBeenCalled();
    TestBed.inject(HttpTestingController).expectNone((req) => req.method === 'PUT');
  });
  it('deshabilita el botón de desactivar la propia cuenta', () => {
    const fixture = pantalla();
    expect(
      fixture.nativeElement.querySelector(
        'button[aria-label="Desactivar cuenta admin@example.com"]',
      ).disabled,
    ).toBe(true);
  });
  it('muestra una cuenta vacía y distingue el acceso rechazado por el servidor', () => {
    const fixture = pantalla([]);
    expect(fixture.nativeElement.textContent).toContain('No hay usuarios para mostrar');
    fixture.componentInstance.data.cargar();
    TestBed.inject(HttpTestingController)
      .expectOne(api)
      .flush({}, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Acceso no autorizado');
    expect(fixture.nativeElement.querySelector('table')).toBeNull();
  });
});
