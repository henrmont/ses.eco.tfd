// src/app/tfd/components/patient-request-travels/travel-passenger-update/travel-passenger-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { TravelPassenger } from '../../../models/travel-passenger.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';
import { TravelPassengerUpdateComponent } from './travel-passenger-update.component';

type TravelPassengerUpdateDialogData = {
  passenger?: TravelPassenger;
};

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('TravelPassengerUpdateComponent', () => {
  let component: TravelPassengerUpdateComponent;
  let fixture: ComponentFixture<TravelPassengerUpdateComponent>;

  let channelInstance: MockBroadcastChannel;
  let travelServiceMock: {
    updatePassenger: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: TravelPassengerUpdateDialogData = {
    passenger: {
      id: 92,
      is_patient: true,
      patient: { name: '  Lucas Ferreira  ' },
      tariff: 320,
      tax: 45,
      discount: 10,
      seat: '7B',
      ticket: 'TKT-92',
    } as unknown as TravelPassenger,
  };

  async function createComponent(
    dialogData: TravelPassengerUpdateDialogData | null = null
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
        imports: [TravelPassengerUpdateComponent],
        providers: [
          { provide: PatientRequestTravelService, useValue: travelServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(TravelPassengerUpdateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(TravelPassengerUpdateComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    travelServiceMock = {
      updatePassenger: vi.fn(),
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

  it('deve criar o componente, abrir BroadcastChannel, preencher formulário e formatar passengerDisplayName', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['passengerDisplayName']()).toBe('Lucas Ferreira (Paciente)');
    expect(component['passengerForm'].value).toEqual({
      tariff: 320,
      tax: 45,
      discount: 10,
      seat: '7B',
      ticket: 'TKT-92',
    });
    expect(component['passengerForm'].valid).toBe(true);
  });

  it('deve formatar passengerDisplayName para acompanhante, nome alternativo, desconhecido ou não informado', async () => {
    await createComponent({
      passenger: {
        id: 93,
        isPatient: false,
        escort: { name: '  Carla Acompanhante  ' },
        tariff: 100,
        tax: 20,
      } as unknown as TravelPassenger,
    });
    expect(component['passengerDisplayName']()).toBe('Carla Acompanhante (Acompanhante)');

    await createComponent({
      passenger: {
        id: 94,
        is_patient: false,
        name: '  Nome Direto  ',
        tariff: 100,
        tax: 20,
      } as unknown as TravelPassenger,
    });
    expect(component['passengerDisplayName']()).toBe('Nome Direto (Acompanhante)');

    await createComponent({
      passenger: {
        id: 95,
        is_patient: true,
        patient: { name: '   ' },
        tariff: 100,
        tax: 20,
      } as unknown as TravelPassenger,
    });
    expect(component['passengerDisplayName']()).toBe('Passageiro Desconhecido (Paciente)');

    await createComponent({});
    expect(component['passengerDisplayName']()).toBe('Não informado');
    expect(component['passengerForm'].invalid).toBe(true);

    await createComponent(null);
    expect(component['passengerDisplayName']()).toBe('Não informado');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente e ignorar erro caso close falhe', () => {
    channelInstance.close.mockImplementationOnce(() => {
      throw new Error('Falha ao fechar canal');
    });

    expect(() => fixture.destroy()).not.toThrow();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('Desconto obrigatório', () => {
    it('deve carregar o desconto gravado do passageiro', () => {
      expect(component['passengerForm'].get('discount')?.value).toBe(10);
    });

    it('deve assumir 0 quando o passageiro gravado não tiver desconto', async () => {
      await createComponent({
        passenger: {
          id: 96,
          is_patient: true,
          tariff: 100,
          tax: 20,
          discount: null,
        } as unknown as TravelPassenger,
      });

      const control = component['passengerForm'].get('discount')!;
      expect(control.value).toBe(0);
      expect(control.valid).toBe(true);
      expect(component['passengerForm'].valid).toBe(true);
    });

    it('deve exigir o desconto quando o campo for apagado e bloquear o envio', () => {
      const control = component['passengerForm'].get('discount')!;

      control.setValue(null);

      expect(control.hasError('required')).toBe(true);
      expect(component['getErrorMessage'](control, 'discount')).toBe(
        'O desconto é obrigatório (use 0 para sem desconto).'
      );

      component['onSubmit']();
      expect(travelServiceMock.updatePassenger).not.toHaveBeenCalled();
    });

    it('deve validar os limites de 0% e 100%', () => {
      const control = component['passengerForm'].get('discount')!;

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
  });

  describe('Mensagens de erro (getErrorMessage)', () => {
    it('deve retornar null quando o controle não existir ou não tiver erros', () => {
      expect(component['getErrorMessage'](null, 'tariff')).toBeNull();
      expect(component['getErrorMessage'](component['passengerForm'].get('tariff'), 'tariff')).toBeNull();
    });

    it('deve exibir as mensagens de tarifa e taxa obrigatórias ou negativas', () => {
      const form = component['passengerForm'];

      form.get('tariff')!.setValue(null);
      expect(component['getErrorMessage'](form.get('tariff'), 'tariff')).toBe(
        'O valor da tarifa é obrigatório.'
      );

      form.get('tax')!.setValue(-5);
      expect(component['getErrorMessage'](form.get('tax'), 'tax')).toBe(
        'O valor da taxa não pode ser negativo.'
      );
    });

    it('deve retornar null para erro sem mensagem mapeada ou campo sem mensagens', () => {
      const control = component['passengerForm'].get('seat')!;
      control.setErrors({ erroDesconhecido: true });

      expect(component['getErrorMessage'](control, 'seat')).toBeNull();
      expect(
        component['getErrorMessage'](component['passengerForm'].get('tariff'), 'campo_inexistente')
      ).toBeNull();
    });
  });

  describe('onSubmit()', () => {
    it('deve exibir mensagem de ID ausente quando passenger.id não existir', async () => {
      await createComponent({
        passenger: { tariff: 150, tax: 30 } as unknown as TravelPassenger,
      });

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador do passageiro não encontrado.'
      );
      expect(travelServiceMock.updatePassenger).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('não deve submeter e deve marcar controles como touched quando formulário for inválido', () => {
      const markAllAsTouchedSpy = vi.spyOn(component['passengerForm'], 'markAllAsTouched');
      component['passengerForm'].patchValue({ tariff: null });

      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(travelServiceMock.updatePassenger).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve normalizar seat e ticket, desabilitar form durante envio, exibir mensagem, notificar canal e fechar dialog no sucesso', () => {
      component['passengerForm'].setValue({
        tariff: 400,
        tax: 50,
        discount: 15,
        seat: '  14D  ',
        ticket: '  TKT-400  ',
      });

      const response$ = new Subject<ApiResponse>();
      travelServiceMock.updatePassenger.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['passengerForm'].disabled).toBe(true);
      expect(travelServiceMock.updatePassenger).toHaveBeenCalledWith(92, {
        tariff: 400,
        tax: 50,
        discount: 15,
        seat: '14D',
        ticket: 'TKT-400',
      });

      response$.next({ message: 'Passageiro salvo pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['passengerForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Passageiro salvo pela API!'
      );
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve converter seat/ticket em branco ou não-string para null e usar mensagem padrão de sucesso', () => {
      component['passengerForm'].setValue({
        tariff: 200,
        tax: 25,
        discount: 0,
        seat: '   ',
        ticket: null,
      });
      travelServiceMock.updatePassenger.mockReturnValueOnce(of({} as ApiResponse));

      component['onSubmit']();

      expect(travelServiceMock.updatePassenger).toHaveBeenCalledWith(92, {
        tariff: 200,
        tax: 25,
        discount: 0,
        seat: null,
        ticket: null,
      });
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Passageiro atualizado com sucesso!'
      );
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e reabilitar formulário em caso de falha', () => {
      travelServiceMock.updatePassenger
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Bilhete já emitido.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Bilhete já emitido.');
      expect(component['isSubmitting']()).toBe(false);
      expect(component['passengerForm'].enabled).toBe(true);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao processar a atualização do passageiro.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});