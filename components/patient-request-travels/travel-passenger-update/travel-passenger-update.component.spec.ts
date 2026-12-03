// src/app/tfd/components/patient-request-travels/travel-passenger-update/travel-passenger-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  TravelPassengerUpdateComponent,
  TravelPassengerUpdateDialogData,
} from './travel-passenger-update.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { TravelPassenger } from '../../../models/travel-passenger.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('TravelPassengerUpdateComponent', () => {
  let component: TravelPassengerUpdateComponent;
  let fixture: ComponentFixture<TravelPassengerUpdateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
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
      id: 42,
      is_patient: true,
      patient: { name: 'Maria Paciente' },
      escort: { name: 'Pedro Acompanhante' },
      name: 'Nome Direto',
      tariff: 300,
      tax: 40,
      discount: 5,
      seat: '14C',
      ticket: 'TK-1234',
    } as unknown as TravelPassenger,
  };

  async function createComponent(
    dialogData: TravelPassengerUpdateDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [TravelPassengerUpdateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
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
    broadcastChannelMock = new MockBroadcastChannel();
    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return broadcastChannelMock;
      })
    );

    travelServiceMock = {
      updatePassenger: vi.fn(),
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
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir BroadcastChannel, preencher formulário e formatar nome como Paciente', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['passengerForm']).toBeDefined();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['passengerDisplayName']()).toBe('Maria Paciente (Paciente)');
    expect(component['passengerForm'].getRawValue()).toEqual({
      tariff: 300,
      tax: 40,
      discount: 5,
      seat: '14C',
      ticket: 'TK-1234',
    });
  });

  it('deve formatar passengerDisplayName para acompanhante, nome direto, desconhecido ou não informado', async () => {
    await createComponent({
      passenger: {
        id: 43,
        isPatient: false,
        escort: { name: 'Pedro Acompanhante' },
      } as unknown as TravelPassenger,
    });
    expect(component['passengerDisplayName']()).toBe('Pedro Acompanhante (Acompanhante)');

    await createComponent({
      passenger: {
        id: 44,
        is_patient: false,
        name: 'Nome Direto',
      } as unknown as TravelPassenger,
    });
    expect(component['passengerDisplayName']()).toBe('Nome Direto (Acompanhante)');

    await createComponent({
      passenger: {
        id: 45,
        is_patient: true,
      } as unknown as TravelPassenger,
    });
    expect(component['passengerDisplayName']()).toBe('Passageiro Desconhecido (Paciente)');

    await createComponent(null);
    expect(component['passengerDisplayName']()).toBe('Não informado');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Atualização do Passageiro (onSubmit)', () => {
    it('deve exibir mensagem e não chamar updatePassenger quando passengerId estiver ausente', async () => {
      await createComponent(null);

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador do passageiro não encontrado.'
      );
      expect(travelServiceMock.updatePassenger).not.toHaveBeenCalled();
    });

    it('não deve chamar updatePassenger quando o formulário for inválido', () => {
      component['passengerForm'].patchValue({ tariff: null });

      component['onSubmit']();

      expect(travelServiceMock.updatePassenger).not.toHaveBeenCalled();
      expect(component['passengerForm'].get('tariff')?.touched).toBe(true);
    });

    it('deve desabilitar formulário durante envio, exibir mensagem, notificar canal e fechar dialog no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      travelServiceMock.updatePassenger.mockReturnValue(pending$.asObservable());

      component['passengerForm'].patchValue({
        tariff: 450,
        tax: 50,
        discount: 15,
        seat: '08A',
        ticket: 'TK-5678',
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['passengerForm'].disabled).toBe(true);
      expect(travelServiceMock.updatePassenger).toHaveBeenCalledWith(42, {
        tariff: 450,
        tax: 50,
        discount: 15,
        seat: '08A',
        ticket: 'TK-5678',
      });

      pending$.next({ message: 'Passageiro atualizado!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Passageiro atualizado!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
      expect(component['passengerForm'].enabled).toBe(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      travelServiceMock.updatePassenger.mockReturnValue(of({} as ApiResponse));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Passageiro atualizado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      travelServiceMock.updatePassenger.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Assento já reservado.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Assento já reservado.');
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      travelServiceMock.updatePassenger.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao processar a atualização do passageiro.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});