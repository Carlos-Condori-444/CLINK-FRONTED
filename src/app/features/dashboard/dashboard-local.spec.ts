import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { DashboardLocalService } from './dashboard-local.service';
import { AuthService } from '../../core/services/auth.service';

describe('Presentación V1 en el navegador', () => {
  let usuario = 5;
  const clave = (id: number) => `clink:v1:presentacion:${id}`;
  beforeEach(() => {
    usuario = 5;
    localStorage.removeItem(clave(5)); localStorage.removeItem(clave(6));
    TestBed.configureTestingModule({ providers: [DashboardLocalService,
      { provide: AuthService, useValue: { getUsuarioId: () => usuario } }] });
  });
  afterEach(() => { vi.restoreAllMocks(); localStorage.removeItem(clave(5)); localStorage.removeItem(clave(6)); TestBed.resetTestingModule(); });
  it('conserva una edición al volver a entrar y la separa de otra cuenta', () => {
    TestBed.inject(DashboardLocalService).editarEnlace(8, { nombrePersonal: 'Local', fuente: 'Canal' });
    const nuevaInstancia = TestBed.runInInjectionContext(() => new DashboardLocalService());
    expect(nuevaInstancia.datos().enlaces[8].nombrePersonal).toBe('Local');
    usuario = 6;
    const otraCuenta = TestBed.runInInjectionContext(() => new DashboardLocalService());
    expect(otraCuenta.datos().enlaces[8]).toBeUndefined();
  });
  it('no anuncia ni aplica un guardado si el navegador rechaza el almacenamiento', () => {
    const local = TestBed.inject(DashboardLocalService);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Sin espacio'); });
    expect(() => local.editarEnlace(8, { nombrePersonal: 'Local', fuente: null })).toThrow();
    expect(local.datos().enlaces[8]).toBeUndefined();
  });
  it('tolera datos locales dañados sin impedir abrir el dashboard', () => {
    localStorage.setItem(clave(5), '{invalido');
    expect(TestBed.inject(DashboardLocalService).datos().enlaces).toEqual({});
  });
});
