// src/app/tfd/components/patient-request-travels/travel-route-detail/travel-route-detail.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TravelCompany } from '../../../enums/travel-company';
import { TravelRoute } from '../../../models/travel-route.model';
import { TravelRouteDetailComponent } from './travel-route-detail.component';

interface TravelRouteDetailDialogData {
  route?: TravelRoute;
}

describe('TravelRouteDetailComponent', () => {
  let component: TravelRouteDetailComponent;
  let fixture: ComponentFixture<TravelRouteDetailComponent>;

  async function createComponent(
    dialogData: TravelRouteDetailDialogData | null,
    options?: { skipInitialDetectChanges?: boolean }
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [TravelRouteDetailComponent],
        providers: [{ provide: MAT_DIALOG_DATA, useValue: dialogData }],
      })
      .overrideComponent(TravelRouteDetailComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(TravelRouteDetailComponent);
    component = fixture.componentInstance;

    if (!options?.skipInitialDetectChanges) {
      fixture.detectChanges();
    }
  }

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, expor config e resolver route quando fornecido', async () => {
    const routeData = {
      id: 18,
      origin: 'Cuiabá',
      destination: 'São Paulo',
    } as unknown as TravelRoute;

    await createComponent({ route: routeData });

    expect(component).toBeTruthy();
    expect(component['config']).toBeDefined();
    expect(component['config'].fallbackLabel).toBe('Não informado');
    expect(component['route']()).toEqual(routeData);
  });

  it('deve retornar route nulo quando route ou MAT_DIALOG_DATA estiverem ausentes', async () => {
    await createComponent({});
    expect(component['route']()).toBeNull();

    await createComponent(null);
    expect(component['route']()).toBeNull();
  });

  describe('formatText() e getAirlineCompanyLabel()', () => {
    it('deve formatar strings com trim ou retornar fallback padrão ou customizado', async () => {
      await createComponent({});

      expect(component['formatText']('  LA3410  ')).toBe('LA3410');
      expect(component['formatText']('   ')).toBe('Não informado');
      expect(component['formatText'](null)).toBe('Não informado');
      expect(component['formatText'](undefined)).toBe('Não informado');
      expect(component['formatText']('', 'N/I')).toBe('N/I');
      expect(component['formatText']('  A320  ', 'N/I')).toBe('A320');
    });

    it('deve converter chave do TravelCompany, retornar chave quando não encontrada ou fallback quando vazia', async () => {
      await createComponent({});

      const [firstKey, firstLabel] = Object.entries(TravelCompany)[0];
      expect(component['getAirlineCompanyLabel'](`  ${firstKey}  `)).toBe(firstLabel);
      expect(component['getAirlineCompanyLabel']('  CIA_DESCONHECIDA  ')).toBe(
        'CIA_DESCONHECIDA'
      );
      expect(component['getAirlineCompanyLabel']('   ')).toBe('Não informada');
      expect(component['getAirlineCompanyLabel'](null)).toBe('Não informada');
      expect(component['getAirlineCompanyLabel'](undefined)).toBe('Não informada');
    });
  });
});