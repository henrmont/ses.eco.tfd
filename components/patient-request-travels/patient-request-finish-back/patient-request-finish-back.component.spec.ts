// src/app/tfd/components/patient-request-travels/patient-request-finish-back/patient-request-finish-back.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';
import { PatientRequestFinishBackComponent } from './patient-request-finish-back.component';

type PatientRequestFinishBackDialogData = {
  patient_request?: PatientRequest;
  back_to_travel?: string;
};

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestFinishBackComponent', () => {
  let component: PatientRequestFinishBackComponent;
  let fixture: ComponentFixture<PatientRequestFinishBackComponent>;

  let channelInstance: MockBroadcastChannel;
  let travelServiceMock: {
    finishBackPatientRequest: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientRequestFinishBackDialogData = {
    patient_request: {
      id: 55,
      back_to_travel: '  Retorno via Cuiabá em 15/12  ',
    } as unknown as PatientRequest,
    back_to_travel: '  Retorno alternativo  ',
  };

  async function createComponent(
    dialogData: PatientRequestFinishBackDialogData | null,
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
        imports: [PatientRequestFinishBackComponent],
        providers: [
          { provide: PatientRequestTravelService, useValue: travelServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestFinishBackComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestFinishBackComponent);
    component = fixture.componentInstance;

    if (!options?.skipInitialDetectChanges) {
      fixture.detectChanges();
    }
  }

  beforeEach(async () => {
    travelServiceMock = {
      finishBackPatientRequest: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel "tfd-travels-channel" e priorizar patient_request.back_to_travel', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['backToTravel']()).toBe('Retorno via Cuiabá em 15/12');
  });

  it('deve usar data.back_to_travel como fallback e "Informação de retorno não disponível." quando ambos ausentes ou vazios', async () => {
    await createComponent({
      patient_request: { id: 55, back_to_travel: '   ' } as unknown as PatientRequest,
      back_to_travel: '  Retorno fallback do dialog  ',
    });
    expect(component['backToTravel']()).toBe('Retorno fallback do dialog');

    await createComponent({
      patient_request: { id: 55 } as unknown as PatientRequest,
      back_to_travel: '   ',
    });
    expect(component['backToTravel']()).toBe('Informação de retorno não disponível.');

    await createComponent(null);
    expect(component['backToTravel']()).toBe('Informação de retorno não disponível.');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('onSubmit()', () => {
    it('deve exibir mensagem de ID inválido e não chamar o serviço quando patient_request.id estiver ausente', async () => {
      await createComponent({ patient_request: {} as PatientRequest });
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação inválido.'
      );
      expect(travelServiceMock.finishBackPatientRequest).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      await createComponent(null);
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(2);
      expect(travelServiceMock.finishBackPatientRequest).not.toHaveBeenCalled();
    });

    it('deve alternar isSubmitting, exibir mensagem do backend, notificar canal e fechar dialog no sucesso', () => {
      const response$ = new Subject<ApiResponse>();
      travelServiceMock.finishBackPatientRequest.mockReturnValueOnce(response$);

      component['onSubmit']();

      expect(travelServiceMock.finishBackPatientRequest).toHaveBeenCalledWith(55);
      expect(component['isSubmitting']()).toBe(true);

      response$.next({ message: 'Retorno concluído pela API!' } as ApiResponse);
      response$.complete();

      expect(component['isSubmitting']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Retorno concluído pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response.message não vier preenchida', () => {
      travelServiceMock.finishBackPatientRequest.mockReturnValueOnce(of({} as ApiResponse));

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Retorno da solicitação finalizado com sucesso!'
      );
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de erro do backend ou fallback e resetar isSubmitting em caso de falha', () => {
      travelServiceMock.finishBackPatientRequest
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Viagem de retorno já finalizada.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Viagem de retorno já finalizada.'
      );
      expect(component['isSubmitting']()).toBe(false);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar finalizar o retorno da solicitação.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});