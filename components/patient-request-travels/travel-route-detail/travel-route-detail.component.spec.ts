// src/app/tfd/components/patient-request-travels/travel-route-detail/travel-route-detail.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  TravelRouteDetailComponent,
  TravelRouteDetailDialogData,
} from './travel-route-detail.component';
import { TravelCompany } from '../../../enums/travel-company';
import { TravelRoute } from '../../../models/travel-route.model';

describe('TravelRouteDetailComponent', () => {
  let component: TravelRouteDetailComponent;
  let fixture: ComponentFixture<TravelRouteDetailComponent>;

  const baseDialogData: TravelRouteDetailDialogData = {
    route: {
      id: 24,
      origin: 'Cuiabá',
      destination: 'São Paulo',
      flight: 'LA3120',
      distance: 1580,
    } as unknown as TravelRoute,
  };

  async function createComponent(
    dialogData: TravelRouteDetailDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [TravelRouteDetailComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(TravelRouteDetailComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(TravelRouteDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await createComponent();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deve criar o componente e expor route a partir de MAT_DIALOG_DATA', () => {
    expect(component).toBeTruthy();
    expect(component['route']()).toEqual(baseDialogData.route);
  });

  it('deve retornar null em route quando route ou data estiverem ausentes', async () => {
    await createComponent({});
    expect(component['route']()).toBeNull();

    await createComponent(null);
    expect(component['route']()).toBeNull();
  });

  describe('getAirlineCompanyLabel', () => {
    it('deve retornar "Não informada" quando key for nula, indefinida ou vazia', () => {
      expect(component['getAirlineCompanyLabel'](null)).toBe('Não informada');
      expect(component['getAirlineCompanyLabel'](undefined)).toBe('Não informada');
      expect(component['getAirlineCompanyLabel']('')).toBe('Não informada');
    });

    it('deve retornar o label correspondente do enum TravelCompany ou a própria key quando não encontrada', () => {
      const entries = Object.entries(TravelCompany);
      if (entries.length > 0) {
        const [firstKey, firstValue] = entries[0];
        expect(component['getAirlineCompanyLabel'](firstKey)).toBe(firstValue);
      }

      expect(component['getAirlineCompanyLabel']('CIA_INEXISTENTE')).toBe('CIA_INEXISTENTE');
    });
  });
});