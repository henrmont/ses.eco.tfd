// src/app/tfd/components/patient-request-travels/travel-passenger-delete/travel-passenger-delete.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { TravelPassenger } from '../../../models/travel-passenger.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';
import { TravelPassengerDeleteComponent } from './travel-passenger-delete.component';

type TravelPassengerDeleteDialogData = {
  passenger?: TravelPassenger;
};

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('TravelPassengerDeleteComponent', () => {
  let component: TravelPassengerDeleteComponent;
  let fixture: ComponentFixture<TravelPassengerDeleteComponent>;

  let channelInstance: MockBroadcastChannel;
  let travelServiceMock: {
    deletePassenger: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: TravelPassengerDeleteDialogData = {
    passenger: {
      id: 61,
      patient: { name: '  Paciente Principal  ' },
      escort: { name: 'Acompanhante Ignorado' },
      name: 'Nome Ignorado',
    } as unknown as TravelPassenger,
  };

  async function createComponent(
    dialogData: TravelPassengerDeleteDialogData | null = null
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
        imports: [TravelPassengerDeleteComponent],
        providers: [
          { provide: PatientRequestTravelService, useValue: travelServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(TravelPassengerDeleteComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(TravelPassengerDeleteComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    travelServiceMock = {
      deletePassenger: vi.fn(),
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

  it('deve criar o componente, abrir BroadcastChannel e resolver passengerId e passengerName', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['passengerId']()).toBe(61);
    expect(component['passengerName']()).toBe('Paciente Principal');
  });

  it('deve resolver passengerName por prioridade (patient -> escort -> name -> fallback) e lidar com ausência de passenger', async () => {
    await createComponent({
      passenger: {
        id: 62,
        patient: { name: '   ' },
        escort: { name: '  Maria Acompanhante  ' },
        name: 'Nome Direto',
      } as unknown as TravelPassenger,
    });
    expect(component['passengerName']()).toBe('Maria Acompanhante');

    await createComponent({
      passenger: {
        id: 63,
        patient: null,
        escort: undefined,
        name: '  Carlos Direto  ',
      } as unknown as TravelPassenger,
    });
    expect(component['passengerName']()).toBe('Carlos Direto');

    await createComponent({
      passenger: { id: 64 } as unknown as TravelPassenger,
    });
    expect(component['passengerName']()).toBe('Não informado');

    await createComponent({});
    expect(component['passengerId']()).toBeNull();
    expect(component['passengerName']()).toBe('Não informado');

    await createComponent(null);
    expect(component['passengerId']()).toBeNull();
    expect(component['passengerName']()).toBe('Não informado');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('onSubmit()', () => {
    it('deve exibir mensagem de ID não encontrado quando passengerId estiver ausente', async () => {
      await createComponent({});

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador do passageiro não encontrado.'
      );
      expect(travelServiceMock.deletePassenger).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve controlar isSubmitting, exibir mensagem, notificar canal e fechar dialog no sucesso', () => {
      const response$ = new Subject<ApiResponse>();
      travelServiceMock.deletePassenger.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(travelServiceMock.deletePassenger).toHaveBeenCalledWith(61);

      response$.next({ message: 'Passageiro excluído pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Passageiro excluído pela API!'
      );
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response.message não vier preenchida', () => {
      travelServiceMock.deletePassenger.mockReturnValueOnce(of({} as ApiResponse));

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Passageiro removido com sucesso!'
      );
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e resetar isSubmitting em caso de falha', () => {
      travelServiceMock.deletePassenger
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Passageiro possui emissão vinculada.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Passageiro possui emissão vinculada.'
      );
      expect(component['isSubmitting']()).toBe(false);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao tentar remover o passageiro.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});