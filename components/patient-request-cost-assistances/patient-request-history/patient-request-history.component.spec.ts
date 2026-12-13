// patient-request-history.component.spec.ts
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog';
import { saveAs } from 'file-saver';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { StorageService } from '../../../../core/services/storage.service';
import { PatientRequestOpinion } from '../../../models/patient-request-opinion.model';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestCostAssistanceService } from '../../../services/patient-request-cost-assistance.service';
import { PatientRequestOpinionDetailComponent } from '../../patient-request-opinions/patient-request-opinion-detail/patient-request-opinion-detail.component';
import { PatientRequestDetailComponent } from '../../patient-requests/patient-request-detail/patient-request-detail.component';
import { PatientRequestMoveFromHistoryComponent } from '../patient-request-move-from-history/patient-request-move-from-history.component';
import { PatientRequestHistoryComponent } from './patient-request-history.component';

vi.mock('file-saver', () => ({
  saveAs: vi.fn(),
}));

interface PatientRequestHistoryDialogData {
  patient_request?: PatientRequest;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestHistoryComponent', () => {
  let component: PatientRequestHistoryComponent;
  let fixture: ComponentFixture<PatientRequestHistoryComponent>;

  let channelInstance: MockBroadcastChannel;
  let costAssistanceServiceMock: {
    getHistoryPatientRequests: ReturnType<typeof vi.fn>;
  };
  let storageServiceMock: {
    download: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogMock: {
    open: ReturnType<typeof vi.fn>;
  };

  const saveAsMock = vi.mocked(saveAs);

  const mockHistory: PatientRequest[] = [
    { id: 70, report: { id: 5 } } as unknown as PatientRequest,
    { id: 71, report: { id: 5 } } as unknown as PatientRequest,
  ];

  const baseDialogData: PatientRequestHistoryDialogData = {
    patient_request: {
      id: 77,
      report: { id: 5 },
    } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestHistoryDialogData | null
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
        imports: [PatientRequestHistoryComponent],
        providers: [
          { provide: PatientRequestCostAssistanceService, useValue: costAssistanceServiceMock },
          { provide: StorageService, useValue: storageServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialog, useValue: dialogMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideProvider(MatDialog, { useValue: dialogMock })
      .overrideComponent(PatientRequestHistoryComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestHistoryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** Limpa o histórico de chamadas do mock do serviço (mantém as implementações). */
  function clearServiceCalls(): void {
    costAssistanceServiceMock.getHistoryPatientRequests.mockClear();
  }

  /** Cria um Blob cujo text() resolve de forma controlada (independe do suporte do jsdom). */
  function createBlob(text: string): Blob {
    const blob = new Blob([text]);
    Object.defineProperty(blob, 'text', { value: () => Promise.resolve(text) });
    return blob;
  }

  /** Cria um HttpErrorResponse com o status e o corpo de erro informados. */
  function httpError(status: number, error: unknown): HttpErrorResponse {
    return new HttpErrorResponse({ status, error });
  }

  beforeEach(async () => {
    costAssistanceServiceMock = {
      getHistoryPatientRequests: vi.fn().mockReturnValue(of(mockHistory)),
    };

    storageServiceMock = {
      download: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogMock = {
      open: vi.fn().mockReturnValue({
        afterClosed: () => of(false),
      }),
    };

    saveAsMock.mockClear();

    await createComponent(baseDialogData);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir o BroadcastChannel e carregar o histórico no init', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(costAssistanceServiceMock.getHistoryPatientRequests).toHaveBeenCalledWith(5, 77);
    expect(component['isLoading']()).toBe(false);
    expect(component['downloadingArchiveId']()).toBeNull();
    expect(component['reportId']()).toBe(5);
    expect(component['requestId']()).toBe(77);
    expect(component['patient_requests']()).toEqual(mockHistory);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('carregamento do histórico', () => {
    it.each([
      ['report ausente', { patient_request: { id: 77 } }],
      ['report sem id', { patient_request: { id: 77, report: {} } }],
      ['patient_request sem id', { patient_request: { report: { id: 5 } } }],
      ['dados sem patient_request', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])(
      'não deve buscar o histórico quando reportId ou requestId estiver ausente e deve finalizar loading (%s)',
      async (_label, dialogData) => {
        clearServiceCalls();

        await createComponent(dialogData as unknown as PatientRequestHistoryDialogData | null);

        expect(costAssistanceServiceMock.getHistoryPatientRequests).not.toHaveBeenCalled();
        expect(component['isLoading']()).toBe(false);
        expect(component['patient_requests']()).toEqual([]);
      }
    );

    it('deve manter isLoading true enquanto a requisição não terminar', async () => {
      const history$ = new Subject<PatientRequest[]>();
      costAssistanceServiceMock.getHistoryPatientRequests.mockReturnValueOnce(history$);

      await createComponent(baseDialogData);
      expect(component['isLoading']()).toBe(true);

      history$.next(mockHistory);
      history$.complete();

      expect(component['isLoading']()).toBe(false);
      expect(component['patient_requests']()).toEqual(mockHistory);
    });

    it('deve aceitar resposta embrulhada em { data }', async () => {
      costAssistanceServiceMock.getHistoryPatientRequests.mockReturnValueOnce(
        of({ data: [mockHistory[0]] })
      );
      await createComponent(baseDialogData);

      expect(component['patient_requests']()).toEqual([mockHistory[0]]);
    });

    it.each([
      ['resposta { } sem data', {}],
      ['resposta nula', null],
    ])('deve tratar %s como lista vazia', async (_label, response) => {
      costAssistanceServiceMock.getHistoryPatientRequests.mockReturnValueOnce(of(response));
      await createComponent(baseDialogData);

      expect(component['patient_requests']()).toEqual([]);
    });

    it('deve tratar erro do backend, fallback e erro nulo ao carregar o histórico', async () => {
      costAssistanceServiceMock.getHistoryPatientRequests.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Falha específica no histórico.' } }))
      );
      await createComponent(baseDialogData);
      expect(component['patient_requests']()).toEqual([]);
      expect(component['isLoading']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Falha específica no histórico.');

      costAssistanceServiceMock.getHistoryPatientRequests.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );
      await createComponent(baseDialogData);
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao carregar o histórico de solicitações.'
      );

      costAssistanceServiceMock.getHistoryPatientRequests.mockReturnValueOnce(
        throwError(() => null)
      );
      await createComponent(baseDialogData);
      expect(component['patient_requests']()).toEqual([]);
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Erro ao carregar o histórico de solicitações.'
      );
    });
  });

  describe('download()', () => {
    it.each([
      ['null', null],
      ['undefined', undefined],
      ['0', 0],
    ])('não deve baixar quando archiveId for %s', (_label, archiveId) => {
      component['download'](archiveId as number | null | undefined, 'arquivo.pdf');

      expect(storageServiceMock.download).not.toHaveBeenCalled();
      expect(component['downloadingArchiveId']()).toBeNull();
    });

    it('deve marcar o arquivo em download, salvar com o nome informado (trim) e limpar o estado ao final', () => {
      const archive = new Blob(['conteúdo']);
      const download$ = new Subject<{ archive?: Blob }>();
      storageServiceMock.download.mockReturnValueOnce(download$);

      component['download'](15, '  laudo.pdf  ');

      expect(storageServiceMock.download).toHaveBeenCalledWith('tfd', 15);
      expect(component['downloadingArchiveId']()).toBe(15);

      download$.next({ archive });
      download$.complete();

      expect(saveAsMock).toHaveBeenCalledWith(archive, 'laudo.pdf');
      expect(component['downloadingArchiveId']()).toBeNull();
    });

    it.each([
      ['nome ausente', undefined],
      ['nome vazio', ''],
      ['nome só com espaços', '   '],
    ])('deve usar o nome padrão "anexo-<id>" quando %s', (_label, name) => {
      const archive = new Blob(['conteúdo']);
      storageServiceMock.download.mockReturnValueOnce(of({ archive }));

      component['download'](15, name);

      expect(saveAsMock).toHaveBeenCalledWith(archive, 'anexo-15');
    });

    it.each([
      ['resposta sem archive', {}],
      ['resposta nula', null],
    ])('não deve chamar saveAs quando %s', (_label, response) => {
      storageServiceMock.download.mockReturnValueOnce(of(response));

      component['download'](15, 'laudo.pdf');

      expect(saveAsMock).not.toHaveBeenCalled();
      expect(component['downloadingArchiveId']()).toBeNull();
    });

    it('não deve iniciar novo download do mesmo arquivo enquanto ele estiver em andamento', () => {
      storageServiceMock.download.mockReturnValueOnce(new Subject());

      component['download'](15, 'laudo.pdf');
      component['download'](15, 'laudo.pdf');

      expect(storageServiceMock.download).toHaveBeenCalledTimes(1);
    });

    it('deve permitir baixar outro arquivo mesmo com um download em andamento', () => {
      storageServiceMock.download
        .mockReturnValueOnce(new Subject())
        .mockReturnValueOnce(new Subject());

      component['download'](15, 'laudo.pdf');
      component['download'](16, 'receita.pdf');

      expect(storageServiceMock.download).toHaveBeenCalledTimes(2);
      expect(component['downloadingArchiveId']()).toBe(16);
    });

    describe('tratamento de erro', () => {
      it.each([
        [
          '403 com Blob JSON contendo message',
          httpError(403, createBlob(JSON.stringify({ message: 'Acesso negado pelo backend.' }))),
          'Acesso negado pelo backend.',
        ],
        [
          '403 com Blob inválido (não JSON)',
          httpError(403, createBlob('texto qualquer')),
          'Você não tem permissão para baixar este arquivo.',
        ],
        [
          '403 com Blob vazio',
          httpError(403, createBlob('')),
          'Você não tem permissão para baixar este arquivo.',
        ],
        [
          '403 com objeto contendo message',
          httpError(403, { message: 'Sem permissão (objeto).' }),
          'Sem permissão (objeto).',
        ],
        [
          '403 sem corpo de erro',
          httpError(403, null),
          'Você não tem permissão para baixar este arquivo.',
        ],
        [
          '500 com Blob JSON sem message (usa o texto bruto)',
          httpError(500, createBlob('{"code":1}')),
          '{"code":1}',
        ],
        [
          '500 com Blob JSON null (usa o texto bruto)',
          httpError(500, createBlob('null')),
          'null',
        ],
        [
          '500 com objeto contendo message não string',
          httpError(500, { message: 123 }),
          'Erro ao realizar o download do arquivo.',
        ],
        [
          '500 com objeto sem message',
          httpError(500, { code: 'X' }),
          'Erro ao realizar o download do arquivo.',
        ],
        [
          '500 com erro em texto puro',
          httpError(500, 'Falha interna'),
          'Erro ao realizar o download do arquivo.',
        ],
      ])('deve exibir a mensagem correta quando %s', async (_label, error, expectedMessage) => {
        storageServiceMock.download.mockReturnValueOnce(throwError(() => error));

        component['download'](15, 'laudo.pdf');

        await vi.waitFor(() => {
          expect(messageServiceMock.showMessage).toHaveBeenCalledWith(expectedMessage);
        });
        expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(1);
        expect(saveAsMock).not.toHaveBeenCalled();
        expect(component['downloadingArchiveId']()).toBeNull();
      });

      it('deve tratar falha ao ler o texto do Blob como mensagem ausente', async () => {
        const blob = new Blob(['x']);
        Object.defineProperty(blob, 'text', {
          value: () => Promise.reject(new Error('falha de leitura')),
        });
        storageServiceMock.download.mockReturnValueOnce(throwError(() => httpError(500, blob)));

        component['download'](15, 'laudo.pdf');

        await vi.waitFor(() => {
          expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
            'Erro ao realizar o download do arquivo.'
          );
        });
      });
    });
  });

  it('deve impedir a propagação do evento de clique', () => {
    const event = { stopPropagation: vi.fn() } as unknown as MouseEvent;

    component['clickEvent'](event);

    expect(event.stopPropagation).toHaveBeenCalledTimes(1);
  });

  describe('Abertura de dialogs', () => {
    const targetRequest = mockHistory[0];

    it('deve abrir PatientRequestDetailComponent com tamanho de detalhe', () => {
      component['showPatientRequest'](targetRequest);

      expect(dialogMock.open).toHaveBeenCalledWith(PatientRequestDetailComponent, {
        width: '1000px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        data: { patient_request: targetRequest },
      });
    });

    it('deve abrir PatientRequestOpinionDetailComponent com tamanho padrão', () => {
      const opinion = { id: 3 } as unknown as PatientRequestOpinion;

      component['showOpinion'](opinion);

      expect(dialogMock.open).toHaveBeenCalledWith(PatientRequestOpinionDetailComponent, {
        width: '1200px',
        height: '700px',
        disableClose: true,
        autoFocus: false,
        data: { opinion },
      });
    });

    it('deve usar a altura padrão quando apenas a largura for informada', () => {
      component['openDialog'](PatientRequestDetailComponent, {}, { width: '600px' });

      expect(dialogMock.open).toHaveBeenLastCalledWith(
        PatientRequestDetailComponent,
        expect.objectContaining({ width: '600px', height: '700px' })
      );
    });

    it('deve abrir PatientRequestMoveFromHistoryComponent e recarregar + notificar canal ao fechar com true', () => {
      const afterClosed$ = new Subject<boolean | undefined>();
      dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });

      const refreshedHistory = [{ id: 80 } as unknown as PatientRequest];
      costAssistanceServiceMock.getHistoryPatientRequests.mockReturnValueOnce(of(refreshedHistory));

      component['movePatientRequestFromHistory'](targetRequest);

      expect(dialogMock.open).toHaveBeenCalledWith(PatientRequestMoveFromHistoryComponent, {
        width: '400px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        data: { patient_request: targetRequest },
      });

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(costAssistanceServiceMock.getHistoryPatientRequests).toHaveBeenCalledTimes(2);
      expect(costAssistanceServiceMock.getHistoryPatientRequests).toHaveBeenLastCalledWith(5, 77);
      expect(component['patient_requests']()).toEqual(refreshedHistory);
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
    });

    it.each([
      ['false', false],
      ['undefined', undefined],
    ])(
      'não deve recarregar nem notificar canal quando o dialog de mover fechar com %s',
      (_label, result) => {
        const afterClosed$ = new Subject<boolean | undefined>();
        dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });

        component['movePatientRequestFromHistory'](targetRequest);

        afterClosed$.next(result);
        afterClosed$.complete();

        expect(costAssistanceServiceMock.getHistoryPatientRequests).toHaveBeenCalledTimes(1);
        expect(channelInstance.postMessage).not.toHaveBeenCalled();
      }
    );
  });
});