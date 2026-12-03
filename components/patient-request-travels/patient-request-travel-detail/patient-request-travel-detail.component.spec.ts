// src/app/tfd/components/patient-request-travels/patient-request-travel-detail/patient-request-travel-detail.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestTravelDetailComponent,
  PatientRequestTravelDetailDialogData,
} from './patient-request-travel-detail.component';
import { TravelCompany } from '../../../enums/travel-company';
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';
import { TravelPassenger } from '../../../models/travel-passenger.model';
import { TravelRoute } from '../../../models/travel-route.model';
import { TravelPassengerDetailComponent } from '../travel-passenger-detail/travel-passenger-detail.component';
import { TravelRouteDetailComponent } from '../travel-route-detail/travel-route-detail.component';

describe('PatientRequestTravelDetailComponent', () => {
  let component: PatientRequestTravelDetailComponent;
  let fixture: ComponentFixture<PatientRequestTravelDetailComponent>;
  let dialogOpenSpy: ReturnType<typeof vi.spyOn>;

  const samplePassenger: TravelPassenger = {
    id: 10,
    name: 'João Silva',
  } as unknown as TravelPassenger;

  const sampleRoute: TravelRoute = {
    id: 20,
    origin: 'Cuiabá',
    destination: 'São Paulo',
  } as unknown as TravelRoute;

  const baseDialogData: PatientRequestTravelDetailDialogData = {
    travel: {
      id: 33,
      passengers: [samplePassenger],
      routes: [sampleRoute],
    } as unknown as PatientRequestTravel,
  };

  async function createComponent(
    dialogData: PatientRequestTravelDetailDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestTravelDetailComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestTravelDetailComponent, {
        set: { template: '' },
      })
      .compileComponents();

    dialogOpenSpy = vi.spyOn(MatDialog.prototype, 'open').mockReturnValue({
      afterClosed: () => of(undefined),
    } as unknown as MatDialogRef<unknown>);

    fixture = TestBed.createComponent(PatientRequestTravelDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await createComponent();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deve criar o componente e expor travel, passengers e routes', () => {
    expect(component).toBeTruthy();
    expect(component['travel']()).toEqual(baseDialogData.travel);
    expect(component['passengers']()).toEqual([samplePassenger]);
    expect(component['routes']()).toEqual([sampleRoute]);
  });

  it('deve retornar null em travel e listas vazias em passengers e routes quando ausentes', async () => {
    await createComponent({});
    expect(component['travel']()).toBeNull();
    expect(component['passengers']()).toEqual([]);
    expect(component['routes']()).toEqual([]);

    await createComponent({
      travel: { id: 99 } as unknown as PatientRequestTravel,
    });
    expect(component['passengers']()).toEqual([]);
    expect(component['routes']()).toEqual([]);

    await createComponent(null);
    expect(component['travel']()).toBeNull();
    expect(component['passengers']()).toEqual([]);
    expect(component['routes']()).toEqual([]);
  });

  describe('getAirlineCompanyLabel', () => {
    it('deve retornar "Não informada" quando key for nula, indefinida ou vazia', () => {
      expect(component['getAirlineCompanyLabel'](null)).toBe('Não informada');
      expect(component['getAirlineCompanyLabel'](undefined)).toBe('Não informada');
      expect(component['getAirlineCompanyLabel']('')).toBe('Não informada');
    });

    it('deve retornar o label correspondente do enum TravelCompany ou a própria key se não encontrada', () => {
      const entries = Object.entries(TravelCompany);
      if (entries.length > 0) {
        const [firstKey, firstValue] = entries[0];
        expect(component['getAirlineCompanyLabel'](firstKey)).toBe(firstValue);
      }

      expect(component['getAirlineCompanyLabel']('COMPANHIA_INEXISTENTE')).toBe(
        'COMPANHIA_INEXISTENTE'
      );
    });
  });

  describe('Sub-dialogs de passageiro e rota', () => {
    it('deve abrir TravelPassengerDetailComponent ao chamar showPassengerDetail', () => {
      component['showPassengerDetail'](samplePassenger);

      expect(dialogOpenSpy).toHaveBeenCalledTimes(1);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        TravelPassengerDetailComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { passenger: samplePassenger },
        })
      );
    });

    it('deve ignorar showPassengerDetail quando passenger for nulo ou indefinido', () => {
      component['showPassengerDetail'](null as unknown as TravelPassenger);
      component['showPassengerDetail'](undefined as unknown as TravelPassenger);

      expect(dialogOpenSpy).not.toHaveBeenCalled();
    });

    it('deve abrir TravelRouteDetailComponent ao chamar showRouteDetail', () => {
      component['showRouteDetail'](sampleRoute);

      expect(dialogOpenSpy).toHaveBeenCalledTimes(1);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        TravelRouteDetailComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { route: sampleRoute },
        })
      );
    });

    it('deve ignorar showRouteDetail quando route for nula ou indefinida', () => {
      component['showRouteDetail'](null as unknown as TravelRoute);
      component['showRouteDetail'](undefined as unknown as TravelRoute);

      expect(dialogOpenSpy).not.toHaveBeenCalled();
    });
  });
});