// src/app/tfd/components/patient-request-travels/travel-passenger-create/travel-passenger-create.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  TravelPassengerCreateComponent,
  TravelPassengerCreateDialogData,
  UnifiedPassengerOption,
} from './travel-passenger-create.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PassengerType } from '../../../enums/passenger-type';
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';
import { TravelPassenger } from '../../../models/travel-passenger.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('TravelPassengerCreateComponent', () => {
  let component: TravelPassengerCreateComponent;
  let fixture: ComponentFixture<TravelPassengerCreateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let travelServiceMock: {
    createPassenger: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: TravelPassengerCreateDialogData = {
    travel: {
      id: 33,
      passengers: [],
      patient_request: {
        report: {
          patient_care: {
            patient: {
              id: 10,
              name: 'Maria Paciente',
              birth_date: '1990-05-10',
            },
            escorts: [
              {
                id: 20,
                name: 'Pedro Acompanhante Ativo',
                status: true,
                birth_date: '2020-01-15',
              },
              {
                id: 21,
                name: 'Carla Acompanhante Inativa',
                status: false,
                birth_date: '1985-03-20',
              },
            ],
          },
        },
      },
    } as unknown as PatientRequestTravel,
  };

  async function createComponent(
    dialogData: TravelPassengerCreateDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [TravelPassengerCreateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestTravelService, useValue: travelServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(TravelPassengerCreateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(TravelPassengerCreateComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-03T12:00:00Z'));

    broadcastChannelMock = new MockBroadcastChannel();
    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return broadcastChannelMock;
      })
    );

    travelServiceMock = {
      createPassenger: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir BroadcastChannel, inicializar formulário e listar opções aptas', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['createPassengerForm']).toBeDefined();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['passengersOptions']()).toEqual([
      {
        id: 10,
        name: 'Maria Paciente',
        isPatient: true,
        typeLabel: 'Paciente',
        birthDate: '1990-05-10',
      },
      {
        id: 20,
        name: 'Pedro Acompanhante Ativo',
        isPatient: false,
        typeLabel: 'Acompanhante',
        birthDate: '2020-01-15',
      },
    ]);
  });

  it('deve filtrar passageiros já cadastrados e retornar lista vazia quando patient_care ausente', async () => {
    await createComponent({
      travel: {
        id: 33,
        passengers: [
          { is_patient: true, patient_id: 10 },
          { is_patient: false, escort_id: 20 },
        ] as unknown as TravelPassenger[],
        patient_request: {
          report: {
            patient_care: {
              patient: { id: 10, name: 'Maria Paciente' },
              escorts: [{ id: 20, name: 'Pedro Acompanhante', status: true }],
            },
          },
        },
      } as unknown as PatientRequestTravel,
    });
    expect(component['passengersOptions']()).toEqual([]);

    await createComponent(null);
    expect(component['passengersOptions']()).toEqual([]);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Envio do formulário e cálculo de tipo de passageiro (onSubmit)', () => {
    it('não deve chamar createPassenger quando formulário for inválido ou travelId/passageiro ausentes', async () => {
      component['onSubmit']();
      expect(travelServiceMock.createPassenger).not.toHaveBeenCalled();
      expect(component['createPassengerForm'].get('passenger')?.touched).toBe(true);

      await createComponent(null);
      component['createPassengerForm'].patchValue({
        passenger: { id: 10, isPatient: true },
        tariff: 100,
        tax: 20,
      });
      component['onSubmit']();
      expect(travelServiceMock.createPassenger).not.toHaveBeenCalled();
    });

    it('deve cadastrar passageiro adulto (ADT) quando idade > 11 ou birthDate ausente', () => {
      const pending$ = new Subject<ApiResponse>();
      travelServiceMock.createPassenger.mockReturnValue(pending$.asObservable());

      const adultOption: UnifiedPassengerOption = {
        id: 10,
        name: 'Maria Paciente',
        isPatient: true,
        birthDate: '1990-05-10',
      };

      component['createPassengerForm'].patchValue({
        passenger: adultOption,
        tariff: 250,
        tax: 35,
        discount: 10,
        seat: '12A',
        ticket: 'TK-999',
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['createPassengerForm'].disabled).toBe(true);
      expect(travelServiceMock.createPassenger).toHaveBeenCalledWith(33, {
        is_patient: true,
        passenger_id: 10,
        type: PassengerType.ADT,
        tariff: 250,
        tax: 35,
        discount: 10,
        seat: '12A',
        ticket: 'TK-999',
      });

      pending$.next({ message: 'Passageiro incluído!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Passageiro incluído!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
      expect(component['createPassengerForm'].enabled).toBe(true);
    });

    it('deve cadastrar passageiro criança (CHD) quando idade <= 11', () => {
      travelServiceMock.createPassenger.mockReturnValue(of({} as ApiResponse));

      const childOption: UnifiedPassengerOption = {
        id: 20,
        name: 'Pedro Criança',
        isPatient: false,
        birthDate: '2015-12-04', // 10 anos em 2026-12-03
      };

      component['createPassengerForm'].patchValue({
        passenger: childOption,
        tariff: 120,
        tax: 15,
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(travelServiceMock.createPassenger).toHaveBeenCalledWith(
        33,
        expect.objectContaining({
          is_patient: false,
          passenger_id: 20,
          type: PassengerType.CHD,
        })
      );
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Passageiro adicionado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      component['createPassengerForm'].patchValue({
        passenger: { id: 10, isPatient: true, birthDate: null },
        tariff: 100,
        tax: 10,
      });

      travelServiceMock.createPassenger.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Passageiro já vinculado à viagem.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Passageiro já vinculado à viagem.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      travelServiceMock.createPassenger.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao processar o cadastro do passageiro.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});