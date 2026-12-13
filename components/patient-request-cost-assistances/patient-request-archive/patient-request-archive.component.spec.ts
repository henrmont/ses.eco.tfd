// patient-request-archive.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';
import { PatientRequestArchiveComponent } from './patient-request-archive.component';

interface PatientRequestArchiveDialogData {
  patient_request?: PatientRequest;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestArchiveComponent', () => {
  let component: PatientRequestArchiveComponent;
  let fixture: ComponentFixture<PatientRequestArchiveComponent>;

  let channelInstance: MockBroadcastChannel;
  let costAssistanceServiceMock: {
    archivePatientRequest: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientRequestArchiveDialogData = {
    patient_request: {
      id: 77,
      report: {
        patient_care: {
          patient: { name: 'Maria da Silva' },
        },
      },
    } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestArchiveDialogData | null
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
        imports: [PatientRequestArchiveComponent],
        providers: [
          { provide: PatientRequestCostAssistanceService, useValue: costAssistanceServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestArchiveComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestArchiveComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    costAssistanceServiceMock = {
      archivePatientRequest: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel e iniciar sem submissão em andamento', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['patientName']()).toBe('Maria da Silva');
    expect(costAssistanceServiceMock.archivePatientRequest).not.toHaveBeenCalled();
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('patientName()', () => {
    it.each([
      ['nome nulo', { id: 1, report: { patient_care: { patient: { name: null } } } }],
      ['nome ausente', { id: 1, report: { patient_care: { patient: {} } } }],
      ['patient ausente', { id: 1, report: { patient_care: {} } }],
      ['patient_care ausente', { id: 1, report: {} }],
      ['report ausente', { id: 1 }],
    ])('deve usar o nome padrão quando %s', async (_label, patientRequest) => {
      await createComponent({ patient_request: patientRequest as unknown as PatientRequest });
      expect(component['patientName']()).toBe('Não informado');
    });

    it.each([
      ['dados sem patient_request', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])('deve usar o nome padrão quando %s', async (_label, dialogData) => {
      await createComponent(dialogData as PatientRequestArchiveDialogData | null);
      expect(component['patientName']()).toBe('Não informado');
    });

    it.each([
      ['string vazia', ''],
      ['nome com espaços nas bordas', '  Maria  '],
    ])(
      'deve manter o valor original quando %s, pois o fallback usa ?? (sem trim)',
      async (_label, name) => {
        await createComponent({
          patient_request: {
            id: 1,
            report: { patient_care: { patient: { name } } },
          } as unknown as PatientRequest,
        });
        expect(component['patientName']()).toBe(name);
      }
    );
  });

  describe('onSubmit()', () => {
    it.each([
      ['patient_request sem id', { patient_request: {} as PatientRequest }],
      ['dados sem patient_request', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])(
      'não deve submeter e deve exibir mensagem de erro quando patientRequestId estiver ausente (%s)',
      async (_label, dialogData) => {
        await createComponent(dialogData as PatientRequestArchiveDialogData | null);

        component['onSubmit']();

        expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
          'Identificador da solicitação inválido.'
        );
        expect(costAssistanceServiceMock.archivePatientRequest).not.toHaveBeenCalled();
        expect(component['isSubmitting']()).toBe(false);
        expect(channelInstance.postMessage).not.toHaveBeenCalled();
        expect(dialogRefMock.close).not.toHaveBeenCalled();
      }
    );

    it('não deve iniciar nova submissão se já estiver submetendo', () => {
      const response$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.archivePatientRequest.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();
      expect(component['isSubmitting']()).toBe(true);

      component['onSubmit']();
      expect(costAssistanceServiceMock.archivePatientRequest).toHaveBeenCalledTimes(1);
    });

    it('deve marcar submissão durante envio, exibir mensagem da API, notificar canal e fechar dialog no sucesso', () => {
      const response$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.archivePatientRequest.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(costAssistanceServiceMock.archivePatientRequest).toHaveBeenCalledWith(77);
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      response$.next({ message: 'Solicitação arquivada pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Solicitação arquivada pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it.each([
      ['response sem message', {}],
      ['response nula', null],
    ])('deve usar mensagem padrão de sucesso quando %s', (_label, response) => {
      costAssistanceServiceMock.archivePatientRequest.mockReturnValueOnce(of(response));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação arquivada com sucesso!'
      );
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e liberar nova submissão em caso de falha', () => {
      costAssistanceServiceMock.archivePatientRequest
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Solicitação possui prestações pendentes.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')))
        .mockReturnValueOnce(throwError(() => null));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação possui prestações pendentes.'
      );
      expect(component['isSubmitting']()).toBe(false);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao tentar arquivar a solicitação.'
      );
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao tentar arquivar a solicitação.'
      );
      expect(costAssistanceServiceMock.archivePatientRequest).toHaveBeenCalledTimes(3);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });
  });
});