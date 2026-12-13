// patient-request-halted.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';
import { PatientRequestHaltedComponent } from './patient-request-halted.component';

interface PatientRequestHaltedDialogData {
  patient_request?: PatientRequest;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestHaltedComponent', () => {
  let component: PatientRequestHaltedComponent;
  let fixture: ComponentFixture<PatientRequestHaltedComponent>;

  let channelInstance: MockBroadcastChannel;
  let costAssistanceServiceMock: {
    haltedPatientRequest: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientRequestHaltedDialogData = {
    patient_request: {
      id: 77,
      is_cost_assistance_bookmark: true,
      report: {
        patient_care: {
          patient: { name: '  Maria da Silva  ' },
        },
      },
    } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestHaltedDialogData | null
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
        imports: [PatientRequestHaltedComponent],
        providers: [
          { provide: PatientRequestCostAssistanceService, useValue: costAssistanceServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestHaltedComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestHaltedComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    costAssistanceServiceMock = {
      haltedPatientRequest: vi.fn(),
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
    expect(component['patientRequestId']()).toBe(77);
    expect(component['isBookmark']()).toBe(true);
    expect(component['patientName']()).toBe('Maria da Silva');
    expect(costAssistanceServiceMock.haltedPatientRequest).not.toHaveBeenCalled();
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('isBookmark()', () => {
    it.each([
      ['is_cost_assistance_bookmark = 1', 1],
      ['is_cost_assistance_bookmark = "1"', '1'],
    ])('deve retornar true quando %s', async (_label, value) => {
      await createComponent({
        patient_request: { id: 1, is_cost_assistance_bookmark: value } as unknown as PatientRequest,
      });
      expect(component['isBookmark']()).toBe(true);
    });

    it.each([
      ['is_cost_assistance_bookmark = false', { id: 1, is_cost_assistance_bookmark: false }],
      ['is_cost_assistance_bookmark = 0', { id: 1, is_cost_assistance_bookmark: 0 }],
      ['is_cost_assistance_bookmark = null', { id: 1, is_cost_assistance_bookmark: null }],
      ['is_cost_assistance_bookmark ausente', { id: 1 }],
    ])('deve retornar false quando %s', async (_label, patientRequest) => {
      await createComponent({ patient_request: patientRequest as unknown as PatientRequest });
      expect(component['isBookmark']()).toBe(false);
    });

    it('deve ignorar is_accountability_bookmark (flag da prestação de contas)', async () => {
      await createComponent({
        patient_request: { id: 1, is_accountability_bookmark: true } as unknown as PatientRequest,
      });
      expect(component['isBookmark']()).toBe(false);
    });

    it.each([
      ['dados sem patient_request', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])('deve retornar false quando %s', async (_label, dialogData) => {
      await createComponent(dialogData as PatientRequestHaltedDialogData | null);
      expect(component['isBookmark']()).toBe(false);
    });
  });

  describe('patientName()', () => {
    it.each([
      ['nome vazio', { id: 1, report: { patient_care: { patient: { name: '' } } } }],
      ['nome só com espaços', { id: 1, report: { patient_care: { patient: { name: '   ' } } } }],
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
      await createComponent(dialogData as PatientRequestHaltedDialogData | null);
      expect(component['patientName']()).toBe('Não informado');
    });
  });

  describe('onSubmit()', () => {
    it.each([
      ['patient_request sem id', { patient_request: {} as PatientRequest }],
      ['dados sem patient_request', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])(
      'não deve submeter e deve exibir mensagem de erro quando patientRequestId estiver ausente (%s)',
      async (_label, dialogData) => {
        await createComponent(dialogData as PatientRequestHaltedDialogData | null);

        component['onSubmit']();

        expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
          'Identificador da solicitação inválido.'
        );
        expect(costAssistanceServiceMock.haltedPatientRequest).not.toHaveBeenCalled();
        expect(component['isSubmitting']()).toBe(false);
        expect(channelInstance.postMessage).not.toHaveBeenCalled();
        expect(dialogRefMock.close).not.toHaveBeenCalled();
      }
    );

    it('não deve iniciar nova submissão se já estiver submetendo', () => {
      const response$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.haltedPatientRequest.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();
      expect(component['isSubmitting']()).toBe(true);

      component['onSubmit']();
      expect(costAssistanceServiceMock.haltedPatientRequest).toHaveBeenCalledTimes(1);
    });

    it('deve marcar submissão durante envio, exibir mensagem da API, notificar canal e fechar dialog no sucesso', () => {
      const response$ = new Subject<ApiResponse>();
      costAssistanceServiceMock.haltedPatientRequest.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(costAssistanceServiceMock.haltedPatientRequest).toHaveBeenCalledWith(77);
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      response$.next({ message: 'Sobrestamento atualizado pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Sobrestamento atualizado pela API!'
      );
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it.each([
      ['response sem message', {}],
      ['response nula', null],
    ])('deve usar mensagem padrão de sucesso quando %s', (_label, response) => {
      costAssistanceServiceMock.haltedPatientRequest.mockReturnValueOnce(of(response));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Status de sobrestamento atualizado!'
      );
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e liberar nova submissão em caso de falha', () => {
      costAssistanceServiceMock.haltedPatientRequest
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Solicitação já está arquivada.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')))
        .mockReturnValueOnce(throwError(() => null));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Solicitação já está arquivada.');
      expect(component['isSubmitting']()).toBe(false);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro operacional ao atualizar o sobrestamento.'
      );
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro operacional ao atualizar o sobrestamento.'
      );
      expect(costAssistanceServiceMock.haltedPatientRequest).toHaveBeenCalledTimes(3);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });
  });
});