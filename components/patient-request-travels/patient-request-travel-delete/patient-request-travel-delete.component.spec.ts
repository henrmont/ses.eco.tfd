// src/app/tfd/components/patient-request-travels/patient-request-travel-delete/patient-request-travel-delete.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';
import { PatientRequestTravelDeleteComponent } from './patient-request-travel-delete.component';

type PatientRequestTravelDeleteDialogData = {
  travel?: PatientRequestTravel;
};

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestTravelDeleteComponent', () => {
  let component: PatientRequestTravelDeleteComponent;
  let fixture: ComponentFixture<PatientRequestTravelDeleteComponent>;

  let channelInstance: MockBroadcastChannel;
  let travelServiceMock: {
    deleteTravel: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientRequestTravelDeleteDialogData = {
    travel: {
      id: 55,
      os: '  OS-2026-0055  ',
    } as unknown as PatientRequestTravel,
  };

  async function createComponent(
    dialogData: PatientRequestTravelDeleteDialogData | null,
    options?: { skipInitialDetectChanges?: boolean }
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
        imports: [PatientRequestTravelDeleteComponent],
        providers: [
          { provide: PatientRequestTravelService, useValue: travelServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestTravelDeleteComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestTravelDeleteComponent);
    component = fixture.componentInstance;

    if (!options?.skipInitialDetectChanges) {
      fixture.detectChanges();
    }
  }

  beforeEach(async () => {
    travelServiceMock = {
      deleteTravel: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel "tfd-travels-channel" e resolver travelId e travelOs', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['travelId']()).toBe(55);
    expect(component['travelOs']()).toBe('OS-2026-0055');
  });

  it('deve usar fallback "Não informado" para travelOs e null para travelId quando ausentes ou em branco', async () => {
    await createComponent({
      travel: {
        id: 55,
        os: '   ',
      } as unknown as PatientRequestTravel,
    });
    expect(component['travelId']()).toBe(55);
    expect(component['travelOs']()).toBe('Não informado');

    await createComponent({});
    expect(component['travelId']()).toBeNull();
    expect(component['travelOs']()).toBe('Não informado');

    await createComponent(null);
    expect(component['travelId']()).toBeNull();
    expect(component['travelOs']()).toBe('Não informado');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente e ignorar erro caso já esteja encerrado', () => {
    channelInstance.close.mockImplementationOnce(() => {
      throw new Error('Canal já encerrado');
    });

    expect(() => fixture.destroy()).not.toThrow();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('onSubmit()', () => {
    it('deve exibir mensagem de ID inválido e não chamar o serviço quando travel.id estiver ausente', async () => {
      await createComponent({ travel: {} as PatientRequestTravel });
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da viagem não encontrado.'
      );
      expect(travelServiceMock.deleteTravel).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      await createComponent(null);
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(2);
      expect(travelServiceMock.deleteTravel).not.toHaveBeenCalled();
    });

    it('deve alternar isSubmitting, exibir mensagem do backend, notificar canal e fechar dialog no sucesso', () => {
      const response$ = new Subject<ApiResponse>();
      travelServiceMock.deleteTravel.mockReturnValueOnce(response$);

      component['onSubmit']();

      expect(travelServiceMock.deleteTravel).toHaveBeenCalledWith(55);
      expect(component['isSubmitting']()).toBe(true);

      response$.next({ message: 'Viagem excluída pela API!' } as ApiResponse);
      response$.complete();

      expect(component['isSubmitting']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Viagem excluída pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response.message não vier preenchida', () => {
      travelServiceMock.deleteTravel.mockReturnValueOnce(of({} as ApiResponse));

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Viagem removida com sucesso!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de erro do backend ou fallback e resetar isSubmitting em caso de falha', () => {
      travelServiceMock.deleteTravel
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Viagem vinculada a passagem emitida.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Viagem vinculada a passagem emitida.'
      );
      expect(component['isSubmitting']()).toBe(false);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao tentar remover a viagem.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});