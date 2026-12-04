// src/app/tfd/components/patient-request-cost-assistances/patient-request-history/patient-request-history.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { saveAs } from 'file-saver';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestHistoryComponent,
  PatientRequestHistoryDialogData,
} from './patient-request-history.component';
import { MessageService } from '../../../../core/services/message.service';
import { StorageService } from '../../../../core/services/storage.service';
import { PatientRequestOpinion } from '../../../models/patient-request-opinion.model';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';
import { PatientRequestOpinionDetailComponent } from '../../patient-request-opinions/patient-request-opinion-detail/patient-request-opinion-detail.component';
import { PatientRequestDetailComponent } from '../../patient-requests/patient-request-detail/patient-request-detail.component';
import { PatientRequestMoveFromHistoryComponent } from '../patient-request-move-from-history/patient-request-move-from-history.component';

vi.mock('file-saver', () => ({
  saveAs: vi.fn(),
}));

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestHistoryComponent', () => {
  let component: PatientRequestHistoryComponent;
  let fixture: ComponentFixture<PatientRequestHistoryComponent>;
  let dialogOpenSpy: ReturnType<typeof vi.spyOn>;

  let broadcastChannelMock: MockBroadcastChannel;
  let costAssistanceServiceMock: {
    getHistoryPatientRequests: ReturnType<typeof vi.fn>;
  };
  let storageServiceMock: {
    download: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };

  const sampleHistoryRequest: PatientRequest = {
    id: 101,
    protocol: '2026/001',
  } as unknown as PatientRequest;

  const baseDialogData: PatientRequestHistoryDialogData = {
    patient_request: {
      id: 33,
      report: {
        id: 90,
      },
    } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestHistoryDialogData | null = baseDialogData,
    options?: {
      autoFetchHistory?: PatientRequest[] | { data?: PatientRequest[] };
      dialogAfterClosedValue?: unknown;
    }
  ): Promise<void> {
    if (options?.autoFetchHistory !== undefined) {
      costAssistanceServiceMock.getHistoryPatientRequests.mockReturnValue(
        of(options.autoFetchHistory)
      );
    }

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestHistoryComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestCostAssistanceService, useValue: costAssistanceServiceMock },
          { provide: StorageService, useValue: storageServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestHistoryComponent, {
        set: { template: '' },
      })
      .compileComponents();

    const afterClosedValue = options?.dialogAfterClosedValue ?? undefined;
    dialogOpenSpy = vi.spyOn(MatDialog.prototype, 'open').mockReturnValue({
      afterClosed: () => of(afterClosedValue),
    } as unknown as MatDialogRef<unknown>);

    fixture = TestBed.createComponent(PatientRequestHistoryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    vi.clearAllMocks();

    broadcastChannelMock = new MockBroadcastChannel();
    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return broadcastChannelMock;
      })
    );

    costAssistanceServiceMock = {
      getHistoryPatientRequests: vi.fn(() => of([sampleHistoryRequest])),
    };

    storageServiceMock = {
      download: vi.fn(() => of({})),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    await createComponent();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir o BroadcastChannel e carregar o histórico inicial', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(costAssistanceServiceMock.getHistoryPatientRequests).toHaveBeenCalledTimes(1);
    expect(costAssistanceServiceMock.getHistoryPatientRequests).toHaveBeenCalledWith(90, 33);
    expect(component['isLoading']()).toBe(false);
    expect(component['patient_requests']()).toEqual([sampleHistoryRequest]);
  });

  it('deve aceitar resposta no formato { data }', async () => {
    await createComponent(baseDialogData, {
      autoFetchHistory: { data: [sampleHistoryRequest] },
    });

    expect(component['patient_requests']()).toEqual([sampleHistoryRequest]);
  });

  it('deve encerrar loading e não chamar getHistoryPatientRequests quando reportId ou requestId estiverem ausentes', async () => {
    costAssistanceServiceMock.getHistoryPatientRequests.mockClear();

    await createComponent({
      patient_request: { id: 33 } as unknown as PatientRequest,
    });
    expect(costAssistanceServiceMock.getHistoryPatientRequests).not.toHaveBeenCalled();
    expect(component['isLoading']()).toBe(false);

    await createComponent({
      patient_request: { report: { id: 90 } } as unknown as PatientRequest,
    });
    expect(costAssistanceServiceMock.getHistoryPatientRequests).not.toHaveBeenCalled();
    expect(component['isLoading']()).toBe(false);

    await createComponent(null);
    expect(costAssistanceServiceMock.getHistoryPatientRequests).not.toHaveBeenCalled();
    expect(component['isLoading']()).toBe(false);
  });

  it('deve gerenciar isLoading durante o carregamento assíncrono do histórico', async () => {
    const pending$ = new Subject<PatientRequest[]>();
    costAssistanceServiceMock.getHistoryPatientRequests.mockReturnValue(pending$.asObservable());

    await createComponent(baseDialogData);
    expect(component['isLoading']()).toBe(true);

    pending$.next([sampleHistoryRequest]);
    pending$.complete();
    fixture.detectChanges();

    expect(component['isLoading']()).toBe(false);
    expect(component['patient_requests']()).toEqual([sampleHistoryRequest]);
  });

  it('deve limpar lista e exibir mensagem de erro ou fallback ao falhar getHistoryPatientRequests', async () => {
    costAssistanceServiceMock.getHistoryPatientRequests.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'Falha ao consultar histórico.' } }))
    );

    await createComponent(baseDialogData);
    expect(component['patient_requests']()).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Falha ao consultar histórico.');

    costAssistanceServiceMock.getHistoryPatientRequests.mockReturnValueOnce(
      throwError(() => new Error('Erro de rede'))
    );

    await createComponent(baseDialogData);
    expect(component['patient_requests']()).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Não foi possível carregar o histórico de solicitações.'
    );
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('download e clickEvent', () => {
    it('não deve chamar storageService.download quando archiveId estiver ausente ou nulo', () => {
      component['download'](undefined, 'doc.pdf');
      component['download'](null, 'doc.pdf');
      component['download'](0, 'doc.pdf');

      expect(storageServiceMock.download).not.toHaveBeenCalled();
    });

    it('deve chamar saveAs quando response.archive existir e ignorar quando ausente', () => {
      const fakeBlob = new Blob(['conteudo'], { type: 'application/pdf' });
      storageServiceMock.download.mockReturnValueOnce(of({ archive: fakeBlob }));

      component['download'](55, 'laudo.pdf');

      expect(storageServiceMock.download).toHaveBeenCalledWith('tfd', 55);
      expect(saveAs).toHaveBeenCalledWith(fakeBlob, 'laudo.pdf');

      storageServiceMock.download.mockReturnValueOnce(of({}));
      component['download'](56, 'sem-arquivo.pdf');
      expect(saveAs).toHaveBeenCalledTimes(1);
    });

    it('deve exibir mensagem de erro da API ou fallback ao falhar download', () => {
      storageServiceMock.download.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Arquivo indisponível no storage.' } }))
      );

      component['download'](57, 'laudo.pdf');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Arquivo indisponível no storage.'
      );

      storageServiceMock.download.mockReturnValueOnce(
        throwError(() => new Error('Erro inesperado'))
      );

      component['download'](58, 'laudo.pdf');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Não foi possível baixar o arquivo.'
      );
    });

    it('deve chamar event.stopPropagation em clickEvent', () => {
      const stopPropagation = vi.fn();
      const event = { stopPropagation } as unknown as MouseEvent;

      component['clickEvent'](event);

      expect(stopPropagation).toHaveBeenCalledTimes(1);
    });
  });

  describe('Modais e movimentação do histórico', () => {
    it('deve abrir PatientRequestDetailComponent com dimensões customizadas', () => {
      component['showPatientRequest'](sampleHistoryRequest);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestDetailComponent,
        expect.objectContaining({
          width: '1000px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          data: { patient_request: sampleHistoryRequest },
        })
      );
    });

    it('deve abrir PatientRequestOpinionDetailComponent com dimensões padrão', () => {
      const opinion = { id: 12 } as unknown as PatientRequestOpinion;

      component['showOpinion'](opinion);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestOpinionDetailComponent,
        expect.objectContaining({
          width: '1200px',
          height: '700px',
          disableClose: true,
          autoFocus: false,
          data: { opinion },
        })
      );
    });

    it('deve abrir PatientRequestMoveFromHistoryComponent, recarregar histórico e notificar canal quando retornar true', async () => {
      await createComponent(baseDialogData, {
        autoFetchHistory: [sampleHistoryRequest],
        dialogAfterClosedValue: true,
      });
      costAssistanceServiceMock.getHistoryPatientRequests.mockClear();

      component['movePatientRequestFromHistory'](sampleHistoryRequest);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestMoveFromHistoryComponent,
        expect.objectContaining({
          width: '400px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          data: { patient_request: sampleHistoryRequest },
        })
      );
      expect(costAssistanceServiceMock.getHistoryPatientRequests).toHaveBeenCalledWith(90, 33);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('não deve recarregar histórico nem notificar canal quando movePatientRequestFromHistory retornar false/undefined', async () => {
      await createComponent(baseDialogData, {
        autoFetchHistory: [sampleHistoryRequest],
        dialogAfterClosedValue: false,
      });
      costAssistanceServiceMock.getHistoryPatientRequests.mockClear();

      component['movePatientRequestFromHistory'](sampleHistoryRequest);

      expect(costAssistanceServiceMock.getHistoryPatientRequests).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
    });
  });
});