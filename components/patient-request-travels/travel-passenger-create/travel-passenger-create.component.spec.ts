// src/app/tfd/components/patient-request-travels/travel-passenger-create/travel-passenger-create.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PassengerType } from '../../../enums/passenger-type';
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';
import { TravelPassenger } from '../../../models/travel-passenger.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';
import { TravelPassengerCreateComponent } from './travel-passenger-create.component';

type UnifiedPassengerOption = {
  id?: number;
  name?: string;
  isPatient?: boolean;
  typeLabel?: string;
  birthDate?: string | Date | null;
};

type TravelPassengerCreateDialogData = {
  travel?: PatientRequestTravel;
  currentPassengers?: TravelPassenger[];
  passengers?: TravelPassenger[];
};

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('TravelPassengerCreateComponent', () => {
  let component: TravelPassengerCreateComponent;
  let fixture: ComponentFixture<TravelPassengerCreateComponent>;

  let channelInstance: MockBroadcastChannel;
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
      id: 300,
      patient_request: {
        report: {
          patient_care: {
            patient: {
              id: 10,
              name: '  João Paciente  ',
              birth_date: '1985-05-10',
            },
            escorts: [
              { id: 20, name: 'Maria Acompanhante', birth_date: '2020-12-25', status: true },
              { id: 21, name: '   ', birth_date: '2015-01-01', status: true },
              { id: 22, name: 'Acompanhante Inativo', birth_date: '1990-01-01', status: false },
            ],
          },
        },
      },
      passengers: [],
    } as unknown as PatientRequestTravel,
  };

  async function createComponent(
    dialogData: TravelPassengerCreateDialogData | null = null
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
        imports: [TravelPassengerCreateComponent],
        providers: [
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
    travelServiceMock = {
      createPassenger: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent(baseDialogData);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir BroadcastChannel, inicializar formulário e carregar opções aptas', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['createPassengerForm']).toBeDefined();
    expect(component['createPassengerForm'].invalid).toBe(true);
    expect(component['passengersOptions']()).toEqual([
      {
        id: 10,
        name: 'João Paciente',
        isPatient: true,
        typeLabel: 'Paciente',
        birthDate: '1985-05-10',
      },
      {
        id: 20,
        name: 'Maria Acompanhante',
        isPatient: false,
        typeLabel: 'Acompanhante',
        birthDate: '2020-12-25',
      },
      {
        id: 21,
        name: 'Sem nome',
        isPatient: false,
        typeLabel: 'Acompanhante',
        birthDate: '2015-01-01',
      },
    ]);
  });

  it('deve retornar opções vazias quando patient_care não existir e tratar paciente sem nome ou acompanhantes não-array', async () => {
    await createComponent({});
    expect(component['passengersOptions']()).toEqual([]);

    await createComponent({
      travel: {
        id: 301,
        patient_request: {
          report: {
            patient_care: {
              patient: { id: 15, name: '' },
              escorts: null,
            },
          },
        },
      } as unknown as PatientRequestTravel,
    });

    expect(component['passengersOptions']()).toEqual([
      {
        id: 15,
        name: 'Sem nome',
        isPatient: true,
        typeLabel: 'Paciente',
        birthDate: null,
      },
    ]);
  });

  it('deve filtrar passageiros já cadastrados em currentPassengers, passengers ou travel.passengers', async () => {
    await createComponent({
      travel: baseDialogData.travel,
      currentPassengers: [
        { is_patient: true, patient_id: 10 },
        { isPatient: false, escort: { id: 20 } },
        { typeLabel: 'Acompanhante', passenger_id: 21 },
      ] as unknown as TravelPassenger[],
    });

    expect(component['passengersOptions']()).toEqual([]);

    await createComponent({
      travel: baseDialogData.travel,
      passengers: [
        { typeLabel: 'Paciente', id: 10 },
      ] as unknown as TravelPassenger[],
    });

    expect(component['passengersOptions']()).toHaveLength(2);
    expect(component['passengersOptions']().map((o) => o.id)).toEqual([20, 21]);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente e ignorar falha no close', () => {
    channelInstance.close.mockImplementationOnce(() => {
      throw new Error('Erro ao fechar canal');
    });

    expect(() => fixture.destroy()).not.toThrow();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('Desconto obrigatório', () => {
    it('deve iniciar o desconto com o valor padrão 0 e válido', () => {
      const control = component['createPassengerForm'].get('discount')!;

      expect(control.value).toBe(0);
      expect(control.valid).toBe(true);
    });

    it('deve exigir o desconto quando o campo for apagado', () => {
      const control = component['createPassengerForm'].get('discount')!;

      control.setValue(null);

      expect(control.hasError('required')).toBe(true);
      expect(component['getErrorMessage'](control, 'discount')).toBe(
        'O desconto é obrigatório (use 0 para sem desconto).'
      );
    });

    it('deve validar os limites de 0% e 100%', () => {
      const control = component['createPassengerForm'].get('discount')!;

      control.setValue(-1);
      expect(component['getErrorMessage'](control, 'discount')).toBe(
        'O desconto não pode ser menor que 0%.'
      );

      control.setValue(101);
      expect(component['getErrorMessage'](control, 'discount')).toBe(
        'O desconto não pode exceder 100%.'
      );

      control.setValue(100);
      expect(control.valid).toBe(true);
    });

    it('não deve enviar quando o desconto estiver vazio', () => {
      component['createPassengerForm'].setValue({
        passenger: { id: 10, isPatient: true, birthDate: '1985-05-10' },
        tariff: 500,
        tax: 60,
        discount: null,
        seat: null,
        ticket: null,
      });

      component['onSubmit']();

      expect(travelServiceMock.createPassenger).not.toHaveBeenCalled();
      expect(component['createPassengerForm'].get('discount')?.touched).toBe(true);
    });
  });

  describe('Mensagens de erro (getErrorMessage)', () => {
    it('deve retornar null quando o controle não existir ou não tiver erros', () => {
      expect(component['getErrorMessage'](null, 'tariff')).toBeNull();

      const control = component['createPassengerForm'].get('tariff')!;
      control.setValue(10);
      expect(component['getErrorMessage'](control, 'tariff')).toBeNull();
    });

    it('deve exibir a mensagem de passageiro obrigatório e priorizá-la sobre duplicidade', () => {
      const control = component['createPassengerForm'].get('passenger')!;

      expect(component['getErrorMessage'](control, 'passenger')).toBe(
        'A seleção do passageiro é obrigatória.'
      );

      control.setErrors({ passengerExists: true, required: true });
      expect(component['getErrorMessage'](control, 'passenger')).toBe(
        'A seleção do passageiro é obrigatória.'
      );

      control.setErrors({ passengerExists: true });
      expect(component['getErrorMessage'](control, 'passenger')).toBe(
        'Este passageiro já está cadastrado nesta viagem.'
      );
    });

    it('deve exibir as mensagens de tarifa e taxa obrigatórias ou negativas', () => {
      const form = component['createPassengerForm'];

      expect(component['getErrorMessage'](form.get('tariff'), 'tariff')).toBe(
        'O valor é obrigatório.'
      );

      form.get('tax')!.setValue(-10);
      expect(component['getErrorMessage'](form.get('tax'), 'tax')).toBe(
        'O valor não pode ser negativo.'
      );
    });

    it('deve retornar null para erro sem mensagem mapeada ou campo sem mensagens', () => {
      const control = component['createPassengerForm'].get('seat')!;
      control.setErrors({ erroDesconhecido: true });

      expect(component['getErrorMessage'](control, 'seat')).toBeNull();
      expect(
        component['getErrorMessage'](component['createPassengerForm'].get('tariff'), 'campo_inexistente')
      ).toBeNull();
    });
  });

  describe('onSubmit() e cálculo de tipo de passageiro (ADT / CHD)', () => {
    it('não deve submeter e deve marcar controles como touched quando formulário for inválido ou faltar travel.id/passageiro', async () => {
      const markAllAsTouchedSpy = vi.spyOn(
        component['createPassengerForm'],
        'markAllAsTouched'
      );

      component['onSubmit']();
      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(travelServiceMock.createPassenger).not.toHaveBeenCalled();

      await createComponent({ travel: {} as PatientRequestTravel });
      const option: UnifiedPassengerOption = {
        id: 10,
        name: 'Paciente',
        isPatient: true,
        birthDate: '1990-01-01',
      };
      component['createPassengerForm'].setValue({
        passenger: option,
        tariff: 250,
        tax: 50,
        discount: 0,
        seat: '12A',
        ticket: 'TKT-123',
      });

      component['onSubmit']();
      expect(travelServiceMock.createPassenger).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve enviar CHD para criança com 11 anos ou menos (incluindo aniversário ainda não ocorrido no ano) e ADT para maior de 11 anos', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 11, 11, 12, 0, 0)); // 2026-12-11

      try {
        travelServiceMock.createPassenger.mockReturnValue(of({} as ApiResponse));

        // Nasceu em 2015-12-20 -> completa 11 anos em 20 dias -> idade 10 -> CHD
        component['createPassengerForm'].setValue({
          passenger: { id: 20, isPatient: false, birthDate: '2015-12-20' },
          tariff: 100,
          tax: 20,
          discount: 10,
          seat: '  4C  ',
          ticket: '  ABC123  ',
        });
        component['onSubmit']();
        expect(travelServiceMock.createPassenger).toHaveBeenLastCalledWith(300, {
          is_patient: false,
          passenger_id: 20,
          type: PassengerType.CHD,
          tariff: 100,
          tax: 20,
          discount: 10,
          seat: '4C',
          ticket: 'ABC123',
        });

        // Nasceu em 2015-01-01 -> já fez 11 anos em 2026 -> CHD
        component['createPassengerForm'].setValue({
          passenger: { id: 21, isPatient: false, birthDate: '2015-01-01' },
          tariff: 100,
          tax: 20,
          discount: 0,
          seat: '   ',
          ticket: '',
        });
        component['onSubmit']();
        expect(travelServiceMock.createPassenger).toHaveBeenLastCalledWith(300, {
          is_patient: false,
          passenger_id: 21,
          type: PassengerType.CHD,
          tariff: 100,
          tax: 20,
          discount: 0,
          seat: null,
          ticket: null,
        });

        // Nasceu em 2014-12-11 -> completou 12 anos hoje -> ADT
        component['createPassengerForm'].setValue({
          passenger: { id: 10, isPatient: true, birthDate: '2014-12-11' },
          tariff: 300,
          tax: 40,
          discount: 0,
          seat: null,
          ticket: null,
        });
        component['onSubmit']();
        expect(travelServiceMock.createPassenger).toHaveBeenLastCalledWith(300, {
          is_patient: true,
          passenger_id: 10,
          type: PassengerType.ADT,
          tariff: 300,
          tax: 40,
          discount: 0,
          seat: null,
          ticket: null,
        });

        // Sem data de nascimento -> ADT
        component['createPassengerForm'].setValue({
          passenger: { id: 10, isPatient: true, birthDate: null },
          tariff: 300,
          tax: 40,
          discount: 0,
          seat: null,
          ticket: null,
        });
        component['onSubmit']();
        expect(travelServiceMock.createPassenger).toHaveBeenLastCalledWith(300, {
          is_patient: true,
          passenger_id: 10,
          type: PassengerType.ADT,
          tariff: 300,
          tax: 40,
          discount: 0,
          seat: null,
          ticket: null,
        });
      } finally {
        vi.useRealTimers();
      }
    });

    it('deve desabilitar formulário durante envio, exibir mensagem, notificar canal e fechar dialog no sucesso', () => {
      component['createPassengerForm'].setValue({
        passenger: { id: 10, isPatient: true, birthDate: '1985-05-10' },
        tariff: 500,
        tax: 60,
        discount: 5,
        seat: '1A',
        ticket: 'TK-999',
      });

      const response$ = new Subject<ApiResponse>();
      travelServiceMock.createPassenger.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['createPassengerForm'].disabled).toBe(true);

      response$.next({ message: 'Passageiro incluído pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['createPassengerForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Passageiro incluído pela API!'
      );
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response.message não vier preenchida', () => {
      component['createPassengerForm'].setValue({
        passenger: { id: 10, isPatient: true, birthDate: '1985-05-10' },
        tariff: 500,
        tax: 60,
        discount: 0,
        seat: null,
        ticket: null,
      });
      travelServiceMock.createPassenger.mockReturnValueOnce(of({} as ApiResponse));

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Passageiro adicionado com sucesso!'
      );
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e reabilitar formulário em caso de falha', () => {
      component['createPassengerForm'].setValue({
        passenger: { id: 10, isPatient: true, birthDate: '1985-05-10' },
        tariff: 500,
        tax: 60,
        discount: 0,
        seat: null,
        ticket: null,
      });

      travelServiceMock.createPassenger
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Assento já ocupado.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Assento já ocupado.');
      expect(component['isSubmitting']()).toBe(false);
      expect(component['createPassengerForm'].enabled).toBe(true);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao processar o cadastro do passageiro.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});