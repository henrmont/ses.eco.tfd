// src/app/tfd/components/patient-request-travels/patient-request-travels/patient-request-travels.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestTravelsComponent,
  PatientRequestTravelDialogData,
} from './patient-request-travels.component';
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

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
}

describe('PatientRequestTravelsComponent', () => {
  let component: PatientRequestTravelsComponent;
  let fixture: ComponentFixture<PatientRequestTravelsComponent>;
  let dialogOpenSpy: ReturnType<typeof vi.spyOn>;

  let broadcastChannelMock: MockBroadcastChannel;
  let travelServiceMock: {
    getTravels: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };

  const sampleTravel: PatientRequestTravel = {
    id: 101,
    os: 'OS-2026-01',
    type: 'Ida e Volta',
    company: 'LATAM',
  } as unknown as PatientRequestTravel;

  const baseDialogData: PatientRequestTravelDialogData = {
    patient_request: {
      id: 33,
    } as unknown as PatientRequest,
    roles: [
      {
        permissions: [{ name: 'travels.create' }, { name: 'travels.update' }],
      } as unknown as Role,
    ],
  };

  async function createComponent(
    dialogData: PatientRequestTravelDialogData | null = baseDialogData,
    options?: {
      autoFetchTravels?: PatientRequestTravel[];
      dialogAfterClosedValue?: unknown;
    }
  ): Promise<void> {
    if (options?.autoFetchTravels !== undefined) {
      travelServiceMock.getTravels.mockReturnValue(of(options.autoFetchTravels));
    }

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestTravelsComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestTravelService, useValue: travelServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestTravelsComponent, {
        set: { template: '' },
      })
      .compileComponents();

    const afterClosedValue = options?.dialogAfterClosedValue ?? undefined;
    dialogOpenSpy = vi.spyOn(MatDialog.prototype, 'open').mockReturnValue({
      afterClosed: () => of(afterClosedValue),
    } as unknown as MatDialogRef<unknown>);

    fixture = TestBed.createComponent(PatientRequestTravelsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    broadcastChannelMock = new MockBroadcastChannel();
    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return broadcastChannelMock;
      })
    );

    travelServiceMock = {
      getTravels: vi.fn(() => of([sampleTravel])),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    await createComponent();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir BroadcastChannel, buscar viagens e preencher dataSource', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(travelServiceMock.getTravels).toHaveBeenCalledTimes(1);
    expect(travelServiceMock.getTravels).toHaveBeenCalledWith(33);
    expect(component['isLoading']()).toBe(false);
    expect(component['dataSource'].data).toEqual([sampleTravel]);
    expect(component['patientRequestId']()).toBe(33);
  });

  it('deve definir isLoading como false e não chamar getTravels quando patientRequestId estiver ausente', async () => {
    travelServiceMock.getTravels.mockClear();

    await createComponent(null);

    expect(travelServiceMock.getTravels).not.toHaveBeenCalled();
    expect(component['isLoading']()).toBe(false);
    expect(component['patientRequestId']()).toBeNull();
    expect(component['dataSource'].data).toEqual([]);
  });

  it('deve gerenciar isLoading durante carregamento assíncrono de viagens', async () => {
    const pending$ = new Subject<PatientRequestTravel[]>();
    travelServiceMock.getTravels.mockReturnValue(pending$.asObservable());

    await createComponent(baseDialogData);
    expect(component['isLoading']()).toBe(true);

    pending$.next([sampleTravel]);
    pending$.complete();
    fixture.detectChanges();

    expect(component['isLoading']()).toBe(false);
    expect(component['dataSource'].data).toEqual([sampleTravel]);
  });

  it('deve limpar dataSource e exibir mensagem de erro ou fallback ao falhar getTravels', async () => {
    travelServiceMock.getTravels.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'Sem permissão para listar viagens.' } }))
    );

    await createComponent(baseDialogData);
    expect(component['dataSource'].data).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Sem permissão para listar viagens.'
    );

    travelServiceMock.getTravels.mockReturnValueOnce(
      throwError(() => new Error('Falha de rede'))
    );

    await createComponent(baseDialogData);
    expect(component['dataSource'].data).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Não foi possível carregar as passagens da solicitação.'
    );
  });

  it('deve atualizar viagens ao receber mensagem "update" no BroadcastChannel e fechar canal ao destruir', () => {
    travelServiceMock.getTravels.mockClear();
    travelServiceMock.getTravels.mockReturnValue(of([sampleTravel]));

    broadcastChannelMock.onmessage?.({ data: 'outro-evento' } as MessageEvent<string>);
    expect(travelServiceMock.getTravels).not.toHaveBeenCalled();

    broadcastChannelMock.onmessage?.({ data: 'update' } as MessageEvent<string>);
    expect(travelServiceMock.getTravels).toHaveBeenCalledTimes(1);
    expect(travelServiceMock.getTravels).toHaveBeenCalledWith(33);

    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('checkPermissions e getAirlineCompanyLabel', () => {
    it('deve retornar false quando a permissão existir e true quando não existir', () => {
      expect(component['checkPermissions']('travels.create')).toBe(false);
      expect(component['checkPermissions']('travels.delete')).toBe(true);
    });

    it('deve retornar true em checkPermissions quando roles estiver vazio ou ausente', async () => {
      await createComponent({
        patient_request: { id: 33 } as unknown as PatientRequest,
      });

      expect(component['checkPermissions']('travels.create')).toBe(true);
    });

    it('deve formatar label da companhia aérea ou retornar fallback/chave', () => {
      expect(component['getAirlineCompanyLabel'](null)).toBe('Não informada');
      expect(component['getAirlineCompanyLabel'](undefined)).toBe('Não informada');
      expect(component['getAirlineCompanyLabel']('')).toBe('Não informada');

      const entries = Object.entries(TravelCompany);
      if (entries.length > 0) {
        const [firstKey, firstValue] = entries[0];
        expect(component['getAirlineCompanyLabel'](firstKey)).toBe(firstValue);
      }

      expect(component['getAirlineCompanyLabel']('OUTRA_CIA')).toBe('OUTRA_CIA');
    });
  });

  describe('Abertura de dialogs e atualização após fechamento', () => {
    it('deve abrir PatientRequestTravelCreateComponent e atualizar/notificar canal quando retornar truthy', async () => {
      await createComponent(baseDialogData, {
        autoFetchTravels: [sampleTravel],
        dialogAfterClosedValue: true,
      });
      travelServiceMock.getTravels.mockClear();

      component['patientRequestTravelCreate']();

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestTravelCreateComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { patient_request: baseDialogData.patient_request },
        })
      );
      expect(travelServiceMock.getTravels).toHaveBeenCalledWith(33);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('não deve atualizar ou notificar canal quando dialog fechar sem resultado truthy', async () => {
      await createComponent(baseDialogData, {
        autoFetchTravels: [sampleTravel],
        dialogAfterClosedValue: false,
      });
      travelServiceMock.getTravels.mockClear();

      component['patientRequestTravelUpdate'](sampleTravel);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestTravelUpdateComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { travel: sampleTravel },
        })
      );
      expect(travelServiceMock.getTravels).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir dialogs de detalhe, remoção, passageiros, rotas e requisitos com larguras e requiresRefresh adequados', async () => {
      await createComponent(baseDialogData, {
        autoFetchTravels: [sampleTravel],
        dialogAfterClosedValue: true,
      });
      travelServiceMock.getTravels.mockClear();

      component['patientRequestTravelDetail'](sampleTravel);
      expect(dialogOpenSpy).toHaveBeenLastCalledWith(
        PatientRequestTravelDetailComponent,
        expect.objectContaining({
          width: '1000px',
          height: 'auto',
          data: { travel: sampleTravel },
        })
      );
      expect(travelServiceMock.getTravels).not.toHaveBeenCalled();

      component['patientRequestTravelDelete'](sampleTravel);
      expect(dialogOpenSpy).toHaveBeenLastCalledWith(
        PatientRequestTravelDeleteComponent,
        expect.objectContaining({
          width: '400px',
          height: 'auto',
          data: { travel: sampleTravel },
        })
      );
      expect(travelServiceMock.getTravels).toHaveBeenCalledTimes(1);

      component['travelPassengers'](sampleTravel);
      expect(dialogOpenSpy).toHaveBeenLastCalledWith(
        TravelPassengersComponent,
        expect.objectContaining({
          width: '1200px',
          height: 'auto',
          data: { travel: sampleTravel },
        })
      );
      expect(travelServiceMock.getTravels).toHaveBeenCalledTimes(1);

      component['travelRoutes'](sampleTravel);
      expect(dialogOpenSpy).toHaveBeenLastCalledWith(
        TravelRoutesComponent,
        expect.objectContaining({
          width: '1000px',
          height: 'auto',
          data: { travel: sampleTravel },
        })
      );
      expect(travelServiceMock.getTravels).toHaveBeenCalledTimes(1);

      component['patientRequestTravelRequirement'](sampleTravel);
      expect(dialogOpenSpy).toHaveBeenLastCalledWith(
        PatientRequestTravelRequirementComponent,
        expect.objectContaining({
          width: '500px',
          height: 'auto',
          data: { travel: sampleTravel },
        })
      );
      expect(travelServiceMock.getTravels).toHaveBeenCalledTimes(2);
    });
  });
});