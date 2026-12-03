// src/app/tfd/components/patient-request-travels/patient-request-finish-back/patient-request-finish-back.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestFinishBackComponent,
  PatientRequestFinishBackDialogData,
} from './patient-request-finish-back.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestFinishBackComponent', () => {
  let component: PatientRequestFinishBackComponent;
  let fixture: ComponentFixture<PatientRequestFinishBackComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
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
      id: 33,
      back_to_travel: 'Retorno via solicitação (01/12/2026)',
    } as unknown as PatientRequest,
    back_to_travel: 'Retorno via dialog data (02/12/2026)',
  };

  async function createComponent(
    dialogData: PatientRequestFinishBackDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestFinishBackComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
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
      finishBackPatientRequest: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel e priorizar back_to_travel de patient_request', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['backToTravel']()).toBe('Retorno via solicitação (01/12/2026)');
  });

  it('deve usar data.back_to_travel quando patient_request.back_to_travel estiver ausente', async () => {
    await createComponent({
      patient_request: { id: 33 } as unknown as PatientRequest,
      back_to_travel: 'Retorno via dialog data (02/12/2026)',
    });

    expect(component['backToTravel']()).toBe('Retorno via dialog data (02/12/2026)');
  });

  it('deve retornar mensagem padrão em backToTravel quando nenhuma informação estiver disponível', async () => {
    await createComponent({
      patient_request: { id: 33 } as unknown as PatientRequest,
    });
    expect(component['backToTravel']()).toBe('Informação de retorno não disponível.');

    await createComponent(null);
    expect(component['backToTravel']()).toBe('Informação de retorno não disponível.');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Finalização do Retorno (onSubmit)', () => {
    it('deve exibir mensagem e não chamar finishBackPatientRequest quando patient_request.id for inválido', async () => {
      await createComponent(null);

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação inválido.'
      );
      expect(travelServiceMock.finishBackPatientRequest).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve gerenciar isSubmitting, exibir mensagem, notificar canal e fechar dialog no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      travelServiceMock.finishBackPatientRequest.mockReturnValue(pending$.asObservable());

      component['onSubmit']();
      expect(component['isSubmitting']()).toBe(true);
      expect(travelServiceMock.finishBackPatientRequest).toHaveBeenCalledWith(33);

      pending$.next({ message: 'Retorno finalizado!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Retorno finalizado!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      travelServiceMock.finishBackPatientRequest.mockReturnValue(of({} as ApiResponse));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Retorno da solicitação finalizado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      travelServiceMock.finishBackPatientRequest.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Retorno já finalizado.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Retorno já finalizado.');
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      travelServiceMock.finishBackPatientRequest.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar finalizar o retorno da solicitação.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});