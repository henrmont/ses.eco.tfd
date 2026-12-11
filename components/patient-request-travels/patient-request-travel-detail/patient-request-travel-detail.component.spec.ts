// src/app/tfd/components/patient-request-travels/patient-request-travel-detail/patient-request-travel-detail.component.spec.ts
import { Overlay } from '@angular/cdk/overlay';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TravelCompany } from '../../../enums/travel-company';
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';
import { TravelPassenger } from '../../../models/travel-passenger.model';
import { TravelRoute } from '../../../models/travel-route.model';
import { TravelPassengerDetailComponent } from '../travel-passenger-detail/travel-passenger-detail.component';
import { TravelRouteDetailComponent } from '../travel-route-detail/travel-route-detail.component';
import { PatientRequestTravelDetailComponent } from './patient-request-travel-detail.component';

type PatientRequestTravelDetailDialogData = {
  travel?: PatientRequestTravel;
};

describe('PatientRequestTravelDetailComponent', () => {
  let component: PatientRequestTravelDetailComponent;
  let fixture: ComponentFixture<PatientRequestTravelDetailComponent>;

  let noopStrategyMock: symbol;
  let overlayMock: {
    scrollStrategies: {
      noop: ReturnType<typeof vi.fn>;
    };
  };
  let dialogMock: {
    open: ReturnType<typeof vi.fn>;
  };

  const mockPassenger: TravelPassenger = {
    id: 11,
    name: 'Mariana Costa',
  } as unknown as TravelPassenger;

  const mockRoute: TravelRoute = {
    id: 22,
    origin: 'Cuiabá',
    destination: 'São Paulo',
  } as unknown as TravelRoute;

  const baseDialogData: PatientRequestTravelDetailDialogData = {
    travel: {
      id: 300,
      os: 'OS-300',
      passengers: [mockPassenger],
      routes: [mockRoute],
    } as unknown as PatientRequestTravel,
  };

  async function createComponent(
    dialogData: PatientRequestTravelDetailDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestTravelDetailComponent],
        providers: [
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
          { provide: MatDialog, useValue: dialogMock },
          { provide: Overlay, useValue: overlayMock },
        ],
      })
      .overrideComponent(PatientRequestTravelDetailComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestTravelDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    noopStrategyMock = Symbol('noop-scroll-strategy');
    overlayMock = {
      scrollStrategies: {
        noop: vi.fn(() => noopStrategyMock),
      },
    };
    dialogMock = {
      open: vi.fn(() => ({
        afterClosed: () => of(undefined),
      })),
    };

    await createComponent(baseDialogData);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente e expor travel, passengers e routes via computed signals', () => {
    expect(component).toBeTruthy();
    expect(component['travel']()).toEqual(baseDialogData.travel);
    expect(component['passengers']()).toEqual([mockPassenger]);
    expect(component['routes']()).toEqual([mockRoute]);
  });

  it('deve retornar null e listas vazias quando travel ou MAT_DIALOG_DATA estiver ausente', async () => {
    await createComponent({});
    expect(component['travel']()).toBeNull();
    expect(component['passengers']()).toEqual([]);
    expect(component['routes']()).toEqual([]);

    await createComponent(null);
    expect(component['travel']()).toBeNull();
    expect(component['passengers']()).toEqual([]);
    expect(component['routes']()).toEqual([]);
  });

  describe('formatText() e getAirlineCompanyLabel()', () => {
    it('deve retornar texto aparado ou fallback padrão em formatText()', () => {
      expect(component['formatText']('  Cuiabá - MT  ')).toBe('Cuiabá - MT');
      expect(component['formatText']('   ')).toBe('Não informado');
      expect(component['formatText'](null)).toBe('Não informado');
      expect(component['formatText'](undefined, 'Nenhuma descrição informada.')).toBe(
        'Nenhuma descrição informada.'
      );
    });

    it('deve mapear chave conhecida do TravelCompany, retornar chave normalizada ou fallback', () => {
      const [sampleKey, sampleLabel] = Object.entries(TravelCompany)[0];

      expect(component['getAirlineCompanyLabel'](`  ${sampleKey}  `)).toBe(sampleLabel);
      expect(component['getAirlineCompanyLabel']('  OUTRA_CIA  ')).toBe('OUTRA_CIA');
      expect(component['getAirlineCompanyLabel']('   ')).toBe('Não informada');
      expect(component['getAirlineCompanyLabel'](null)).toBe('Não informada');
    });
  });

  describe('showPassengerDetail() e showRouteDetail()', () => {
    it('deve abrir TravelPassengerDetailComponent com configuração esperada', () => {
      component['showPassengerDetail'](mockPassenger);

      expect(overlayMock.scrollStrategies.noop).toHaveBeenCalledTimes(1);
      expect(dialogMock.open).toHaveBeenCalledWith(TravelPassengerDetailComponent, {
        width: '800px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { passenger: mockPassenger },
      });
    });

    it('deve abrir TravelRouteDetailComponent com configuração esperada', () => {
      component['showRouteDetail'](mockRoute);

      expect(overlayMock.scrollStrategies.noop).toHaveBeenCalledTimes(1);
      expect(dialogMock.open).toHaveBeenCalledWith(TravelRouteDetailComponent, {
        width: '800px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { route: mockRoute },
      });
    });

    it('não deve abrir sub-dialog quando passenger ou route for falsy', () => {
      component['showPassengerDetail'](null as unknown as TravelPassenger);
      component['showRouteDetail'](undefined as unknown as TravelRoute);

      expect(dialogMock.open).not.toHaveBeenCalled();
    });
  });
});