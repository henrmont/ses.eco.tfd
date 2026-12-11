// src/app/tfd/components/patient-request-travels/patient-request-travels/patient-request-travels.component.spec.ts
import { Overlay } from '@angular/cdk/overlay';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Role } from '../../../../core/models/role.model';
import { MessageService } from '../../../../core/services/message.service';
import { TravelCompany } from '../../../enums/travel-company';
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';
import { PatientRequestTravelCreateComponent } from '../patient-request-travel-create/patient-request-travel-create.component';
import { PatientRequestTravelDeleteComponent } from '../patient-request-travel-delete/patient-request-travel-delete.component';
import { PatientRequestTravelDetailComponent } from '../patient-request-travel-detail/patient-request-travel-detail.component';
import { PatientRequestTravelRequirementComponent } from '../patient-request-travel-requirement/patient-request-travel-requirement.component';
import { PatientRequestTravelUpdateComponent } from '../patient-request-travel-update/patient-request-travel-update.component';
import { TravelPassengersComponent } from '../travel-passengers/travel-passengers.component';
import { TravelRoutesComponent } from '../travel-routes/travel-routes.component';
import { PatientRequestTravelsComponent } from './patient-request-travels.component';

type PatientRequestTravelDialogData = {
  travel?: PatientRequestTravel;
  patient_request?: PatientRequest;
  roles?: Role[];
};

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestTravelsComponent', () => {
  let component: PatientRequestTravelsComponent;
  let fixture: ComponentFixture<PatientRequestTravelsComponent>;

  let channelInstance: MockBroadcastChannel;
  let travelServiceMock: {
    getTravels: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogMock: {
    open: ReturnType<typeof vi.fn>;
  };
  let overlayMock: {
    scrollStrategies: {
      noop: ReturnType<typeof vi.fn>;
    };
  };
  let noopStrategyMock: unknown;

  const mockTravels: PatientRequestTravel[] = [
    { id: 10, os: 'OS-10', company: 'LATAM' } as unknown as PatientRequestTravel,
    { id: 11, os: 'OS-11', company: 'AZUL' } as unknown as PatientRequestTravel,
  ];

  const baseDialogData: PatientRequestTravelDialogData = {
    patient_request: { id: 77 } as unknown as PatientRequest,
    roles: [
      {
        id: 1,
        permissions: [{ name: 'travel.create' }, { name: 'travel.update' }],
      },
      {
        id: 2,
        permissions: [{ name: 'travel.delete' }],
      },
    ] as unknown as Role[],
  };

  async function createComponent(
    dialogData: PatientRequestTravelDialogData | null = null
  ): Promise<void> {
    channelInstance = new MockBroadcastChannel();

    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return channelInstance;
      })
    );

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestTravelsComponent],
        providers: [
          { provide: PatientRequestTravelService, useValue: travelServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialog, useValue: dialogMock },
          { provide: Overlay, useValue: overlayMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideProvider(MatDialog, { useValue: dialogMock })
      .overrideProvider(Overlay, { useValue: overlayMock })
      .overrideComponent(PatientRequestTravelsComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestTravelsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    travelServiceMock = {
      getTravels: vi.fn().mockReturnValue(of(mockTravels)),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogMock = {
      open: vi.fn().mockReturnValue({
        afterClosed: () => of(false),
      }),
    };

    noopStrategyMock = { type: 'noop-strategy' };
    overlayMock = {
      scrollStrategies: {
        noop: vi.fn(() => noopStrategyMock),
      },
    };

    await createComponent(baseDialogData);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir o BroadcastChannel e carregar as viagens no init', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(travelServiceMock.getTravels).toHaveBeenCalledWith(77);
    expect(component['isLoading']()).toBe(false);
    expect(component['dataSource'].data).toEqual(mockTravels);
    expect(component['patientRequestId']()).toBe(77);
    expect(component['roles']()).toEqual(baseDialogData.roles);
  });

  it('não deve chamar getTravels quando patientRequestId estiver ausente e deve finalizar loading', async () => {
    travelServiceMock.getTravels = vi.fn().mockReturnValue(of([]));
    await createComponent({});
    expect(travelServiceMock.getTravels).not.toHaveBeenCalled();
    expect(component['isLoading']()).toBe(false);
    expect(component['patientRequestId']()).toBeNull();
    expect(component['roles']()).toEqual([]);

    await createComponent(null);
    expect(travelServiceMock.getTravels).not.toHaveBeenCalled();
    expect(component['isLoading']()).toBe(false);
  });

  it('deve tratar resposta vazia e erro do backend ou fallback ao carregar viagens', async () => {
    travelServiceMock.getTravels.mockReturnValueOnce(
      of(null as unknown as PatientRequestTravel[])
    );
    await createComponent(baseDialogData);
    expect(component['dataSource'].data).toEqual([]);

    travelServiceMock.getTravels.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'Falha específica no servidor.' } }))
    );
    await createComponent(baseDialogData);
    expect(component['dataSource'].data).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Falha específica no servidor.'
    );

    travelServiceMock.getTravels.mockReturnValueOnce(throwError(() => new Error('Erro de rede')));
    await createComponent(baseDialogData);
    expect(component['dataSource'].data).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Não foi possível carregar as passagens da solicitação.'
    );
  });

  it('deve atualizar viagens quando receber "update" no BroadcastChannel, ignorar outros eventos e fechar no destroy', () => {
    const updatedTravels = [
      { id: 99, os: 'OS-99' } as unknown as PatientRequestTravel,
    ];
    travelServiceMock.getTravels.mockReturnValueOnce(of(updatedTravels));

    channelInstance.onmessage?.({ data: 'outro-evento' } as MessageEvent<string>);
    expect(travelServiceMock.getTravels).toHaveBeenCalledTimes(1);

    channelInstance.onmessage?.({ data: 'update' } as MessageEvent<string>);
    expect(travelServiceMock.getTravels).toHaveBeenCalledTimes(2);
    expect(travelServiceMock.getTravels).toHaveBeenLastCalledWith(77);
    expect(component['dataSource'].data).toEqual(updatedTravels);

    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('checkPermissions() e getAirlineCompanyLabel()', () => {
    it('deve retornar false quando permissão existir nas roles e true quando não existir', () => {
      expect(component['checkPermissions']('travel.create')).toBe(false);
      expect(component['checkPermissions']('travel.delete')).toBe(false);
      expect(component['checkPermissions']('travel.inexistente')).toBe(true);
    });

    it('deve mapear chave do TravelCompany, retornar chave normalizada ou fallback', () => {
      const [sampleKey, sampleLabel] = Object.entries(TravelCompany)[0];

      expect(component['getAirlineCompanyLabel'](`  ${sampleKey}  `)).toBe(sampleLabel);
      expect(component['getAirlineCompanyLabel']('  CIA_CUSTOM  ')).toBe('CIA_CUSTOM');
      expect(component['getAirlineCompanyLabel']('   ')).toBe('Não informada');
      expect(component['getAirlineCompanyLabel'](null)).toBe('Não informada');
    });
  });

  describe('Abertura de dialogs e sincronização após fechamento', () => {
    const targetTravel = mockTravels[0];

    it('deve abrir PatientRequestTravelCreateComponent e atualizar + notificar canal ao fechar com truthy', () => {
      const afterClosed$ = new Subject<boolean>();
      dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });

      const refreshedTravels = [{ id: 50, os: 'OS-50' } as unknown as PatientRequestTravel];
      travelServiceMock.getTravels.mockReturnValueOnce(of(refreshedTravels));

      component['patientRequestTravelCreate']();

      expect(dialogMock.open).toHaveBeenCalledWith(PatientRequestTravelCreateComponent, {
        width: '800px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { patient_request: baseDialogData.patient_request },
      });

      afterClosed$.next(false);
      expect(travelServiceMock.getTravels).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(travelServiceMock.getTravels).toHaveBeenCalledTimes(2);
      expect(component['dataSource'].data).toEqual(refreshedTravels);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
    });

    it('não deve atualizar viagens nem postar no canal quando dialog fechar com requiresRefresh=false mesmo com resultado truthy', () => {
      const afterClosed$ = new Subject<boolean>();
      dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });

      component['patientRequestTravelDetail'](targetTravel);

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(travelServiceMock.getTravels).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir os demais dialogs com seus respectivos componentes, tamanhos e dados', () => {
      component['patientRequestTravelDetail'](targetTravel);
      expect(dialogMock.open).toHaveBeenLastCalledWith(PatientRequestTravelDetailComponent, {
        width: '1000px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { travel: targetTravel },
      });

      component['patientRequestTravelUpdate'](targetTravel);
      expect(dialogMock.open).toHaveBeenLastCalledWith(PatientRequestTravelUpdateComponent, {
        width: '800px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { travel: targetTravel },
      });

      component['patientRequestTravelDelete'](targetTravel);
      expect(dialogMock.open).toHaveBeenLastCalledWith(PatientRequestTravelDeleteComponent, {
        width: '400px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { travel: targetTravel },
      });

      component['travelPassengers'](targetTravel);
      expect(dialogMock.open).toHaveBeenLastCalledWith(TravelPassengersComponent, {
        width: '1200px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { travel: targetTravel },
      });

      component['travelRoutes'](targetTravel);
      expect(dialogMock.open).toHaveBeenLastCalledWith(TravelRoutesComponent, {
        width: '1000px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { travel: targetTravel },
      });

      component['patientRequestTravelRequirement'](targetTravel);
      expect(dialogMock.open).toHaveBeenLastCalledWith(
        PatientRequestTravelRequirementComponent,
        {
          width: '500px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: noopStrategyMock,
          data: { travel: targetTravel },
        }
      );
    });
  });
});