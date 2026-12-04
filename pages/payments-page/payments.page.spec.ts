// src/app/tfd/pages/payments-page/payments.page.spec.ts
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PaymentsPage } from './payments.page';
import { LoadingComponent } from '../../../core/components/loading-component/loading-component';
import { PatientRequestDetailComponent } from '../../components/patient-requests/patient-request-detail/patient-request-detail.component';
import { PatientRequestUndoComponent } from '../../components/payments/patient-request-undo/patient-request-undo.component';
import { PaymentArchiveComponent } from '../../components/payments/payment-archive/payment-archive.component';
import { PaymentHaltedComponent } from '../../components/payments/payment-halted/payment-halted.component';
import { PaymentMemoComponent } from '../../components/payments/payment-memo/payment-memo.component';
import { PaymentMoveFromOthersComponent } from '../../components/payments/payment-move-from-others/payment-move-from-others.component';
import { PaymentRequirementComponent } from '../../components/payments/payment-requirement/payment-requirement.component';
import { PaymentUpdateComponent } from '../../components/payments/payment-update/payment-update.component';
import { BudgetAllocation } from '../../models/budget-allocation.model';
import { PatientRequest } from '../../models/patient-request.model';
import { Payment } from '../../models/payment.model';
import { TfdUser } from '../../models/user.model';
import { AuthService } from '../../services/auth.service';
import { PaymentService, PaymentsListResponse } from '../../services/payment.service';

class MockBroadcastChannel {
  name: string;
  onmessage: ((ev: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();

  constructor(name: string) {
    this.name = name;
  }
}

describe('PaymentsPage', () => {
  let fixture: ComponentFixture<PaymentsPage>;
  let component: PaymentsPage;

  let channelMock: MockBroadcastChannel;
  let currentUserSignal: ReturnType<typeof signal<TfdUser | null>>;
  let getPaymentsMock: ReturnType<typeof vi.fn>;
  let downloadMergedPdfMock: ReturnType<typeof vi.fn>;
  let dialogOpenSpy: ReturnType<typeof vi.spyOn>;
  let loadingCloseMock: ReturnType<typeof vi.fn>;
  let afterClosed$: Subject<unknown>;

  const longPatientName = 'Maria Fernanda de Albuquerque Vasconcelos Cavalcanti';
  const truncatedLongName = `${longPatientName.slice(0, 32)} ...${longPatientName.slice(-5)}`;

  const sampleBudget = { id: 99, amount: 50000 } as unknown as BudgetAllocation;

  const sampleRoles = [
    {
      permissions: [
        { name: 'tfd/pagamentos listar' },
        { name: 'pagamentos emitir' },
        { name: '' },
      ],
    },
    {},
  ];

  const sampleUser = {
    id: 1,
    roles: sampleRoles,
  } as unknown as TfdUser;

  const samplePayments = [
    {
      id: 101,
      payment_professional_id: 5,
      payment_professional: { name: 'Responsável Pagamento' },
      patient_request: {
        id: 11,
        type: 'Tratamento',
        consultation_date: '2026-05-10',
        medical_status: true,
        social_status: true,
        report: {
          patient_care: {
            patient: {
              name: longPatientName,
              cns: '123456789012345',
            },
          },
        },
      },
    },
    {
      id: 102,
      payment_professional_id: null,
      payment_professional: undefined,
      patient_request: {
        id: 12,
        type: 'Consulta',
        consultation_date: '2026-05-12',
        medical_status: true,
        social_status: false,
        report: {
          patient_care: {
            patient: {
              name: 'João Silva',
              cns: '987654321098765',
            },
          },
        },
      },
    },
    {
      id: 103,
      payment_professional_id: undefined,
      payment_professional: { name: 'Helena Cristina Almeida' },
      patient_request: {
        id: 13,
        type: 'Exame',
        consultation_date: '2026-05-15',
        medical_status: false,
        social_status: false,
        report: {},
      },
    },
    {
      id: 104,
      payment_professional_id: null,
      payment_professional: null,
      patient_request: {
        id: 14,
        medical_status: false,
        social_status: true,
        report: {
          patient_care: {
            patient: {
              name: 'Ana',
            },
          },
        },
      },
    },
  ] as unknown as Payment[];

  const sampleResponse: PaymentsListResponse = {
    payments: samplePayments,
    budget_allocation: sampleBudget,
  } as unknown as PaymentsListResponse;

  async function initPage(
    paymentsStream$: Observable<PaymentsListResponse> = of(sampleResponse),
    userValue: TfdUser | null = sampleUser
  ): Promise<void> {
    fixture?.destroy();
    vi.restoreAllMocks();

    loadingCloseMock = vi.fn();
    afterClosed$ = new Subject<unknown>();

    channelMock = new MockBroadcastChannel('tfd-payments-channel');
    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return channelMock;
      })
    );

    currentUserSignal = signal<TfdUser | null>(userValue);
    getPaymentsMock = vi.fn(() => paymentsStream$);
    downloadMergedPdfMock = vi.fn(() => of(new Blob(['pdf'], { type: 'application/pdf' })));

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PaymentsPage],
        providers: [
          provideRouter([]),
          {
            provide: PaymentService,
            useValue: {
              getPayments: getPaymentsMock,
              downloadMergedPdf: downloadMergedPdfMock,
            },
          },
          { provide: AuthService, useValue: { currentUser: currentUserSignal } },
        ],
      })
      .overrideComponent(PaymentsPage, {
        set: { template: '' },
      })
      .compileComponents();

    dialogOpenSpy = vi.spyOn(MatDialog.prototype, 'open').mockImplementation(((comp: unknown) => {
      if (comp === LoadingComponent) {
        return { close: loadingCloseMock } as unknown as MatDialogRef<unknown>;
      }
      return {
        afterClosed: () => afterClosed$.asObservable(),
      } as unknown as MatDialogRef<unknown>;
    }) as never);

    fixture = TestBed.createComponent(PaymentsPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    fixture?.destroy();
    afterClosed$?.complete();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve inicializar canal, carregar e separar pagamentos (owner e others) com loading e fechar canal/loading ao destruir', async () => {
    await initPage();

    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-payments-channel');
    expect(getPaymentsMock).toHaveBeenCalledTimes(1);
    expect(dialogOpenSpy).toHaveBeenCalledWith(LoadingComponent, {
      height: '200px',
      disableClose: true,
      autoFocus: false,
    });
    expect(loadingCloseMock).toHaveBeenCalledTimes(1);

    expect(component['ownerDataSource'].data).toEqual([
      expect.objectContaining({
        id: 101,
        name: truncatedLongName,
        cns: '123456789012345',
        type: 'Tratamento',
        consultation_date: '2026-05-10',
        budget_allocation: sampleBudget,
      }),
      expect.objectContaining({
        id: 103,
        name: '-',
        cns: '-',
        type: 'Exame',
        responsible: 'Helena Almeida',
        budget_allocation: sampleBudget,
      }),
    ]);

    expect(component['othersDataSource'].data).toEqual([
      expect.objectContaining({
        id: 102,
        name: 'João Silva',
        cns: '987654321098765',
        type: 'Consulta',
        responsible: '-',
        budget_allocation: sampleBudget,
      }),
      expect.objectContaining({
        id: 104,
        name: 'Ana',
        cns: '-',
        responsible: '-',
        budget_allocation: sampleBudget,
      }),
    ]);

    fixture.destroy();
    expect(loadingCloseMock).toHaveBeenCalledTimes(2);
    expect(channelMock.close).toHaveBeenCalledTimes(1);
  });

  it('deve recarregar pagamentos sem loading ao receber "update" no BroadcastChannel', async () => {
    await initPage();
    getPaymentsMock.mockClear();
    dialogOpenSpy.mockClear();
    getPaymentsMock.mockImplementation(() =>
      of({ payments: [samplePayments[0]] } as unknown as PaymentsListResponse)
    );

    channelMock.onmessage?.({ data: 'ignorar' } as MessageEvent<string>);
    expect(getPaymentsMock).not.toHaveBeenCalled();

    channelMock.onmessage?.({ data: 'update' } as MessageEvent<string>);
    expect(getPaymentsMock).toHaveBeenCalledTimes(1);
    expect(dialogOpenSpy).not.toHaveBeenCalled();
    expect(component['ownerDataSource'].data).toHaveLength(1);
    expect(component['othersDataSource'].data).toHaveLength(0);
  });

  it('deve manter ownerDataSource e othersDataSource vazios quando response for vazio ou falhar', async () => {
    await initPage(of({} as PaymentsListResponse));
    expect(component['ownerDataSource'].data).toEqual([]);
    expect(component['othersDataSource'].data).toEqual([]);

    await initPage(throwError(() => new Error('Falha na API')));
    expect(component['ownerDataSource'].data).toEqual([]);
    expect(component['othersDataSource'].data).toEqual([]);
  });

  it('deve filtrar owner e others, chamar firstPage nos paginators, avaliar permissões e status', async () => {
    await initPage();

    const ownerPaginatorMock = {
      firstPage: vi.fn(),
      page: of(),
      _change: of(),
      initialized: of(),
    } as unknown as MatPaginator;

    const othersPaginatorMock = {
      firstPage: vi.fn(),
      page: of(),
      _change: of(),
      initialized: of(),
    } as unknown as MatPaginator;

    component['ownerDataSource'].paginator = ownerPaginatorMock;
    component['othersDataSource'].paginator = othersPaginatorMock;

    component['applyOwnerFilter']({
      target: { value: '  MARIA FERNANDA  ' },
    } as unknown as Event);

    component['applyOthersFilter']({
      target: { value: '  JOÃO SILVA  ' },
    } as unknown as Event);

    expect(component['ownerDataSource'].filter).toBe('maria fernanda');
    expect(component['othersDataSource'].filter).toBe('joão silva');
    expect(ownerPaginatorMock.firstPage).toHaveBeenCalledTimes(1);
    expect(othersPaginatorMock.firstPage).toHaveBeenCalledTimes(1);

    expect(component['checkPermissions']('pagamentos listar')).toBe(false);
    expect(component['checkPermissions']('pagamentos emitir')).toBe(false);
    expect(component['checkPermissions']('pagamentos excluir')).toBe(true);

    const req0 = samplePayments[0].patient_request as PatientRequest;
    const req1 = samplePayments[1].patient_request as PatientRequest;
    expect(component['checkStatus'](req0)).toBe(true);
    expect(component['checkStatus'](req1)).toBe(false);

    currentUserSignal.set({ id: 1, roles: [] } as unknown as TfdUser);
    expect(component['checkPermissions']('pagamentos listar')).toBe(true);
  });

  describe('Download do PDF mesclado (downloadMergedPdf)', () => {
    beforeEach(async () => {
      await initPage();
      dialogOpenSpy.mockClear();
      loadingCloseMock.mockClear();
    });

    it('não deve chamar downloadMergedPdf quando patientRequest.id estiver ausente', () => {
      component['downloadMergedPdf']({} as PatientRequest);
      expect(downloadMergedPdfMock).not.toHaveBeenCalled();
      expect(dialogOpenSpy).not.toHaveBeenCalled();
    });

    it('deve abrir loading, baixar PDF, acionar download e revogar URL no sucesso', () => {
      const createObjectURLMock = vi.fn().mockReturnValue('blob:http://localhost/processo-11');
      const revokeObjectURLMock = vi.fn();
      vi.stubGlobal('URL', {
        createObjectURL: createObjectURLMock,
        revokeObjectURL: revokeObjectURLMock,
      });

      let downloadAttr = '';
      const clickMock = vi.fn();
      const realCreateElement = document.createElement.bind(document);
      vi.spyOn(document, 'createElement').mockImplementation(((tagName: string) => {
        const el = realCreateElement(tagName);
        if (tagName === 'a') {
          Object.defineProperty(el, 'download', {
            set: (val: string) => {
              downloadAttr = val;
            },
            get: () => downloadAttr,
            configurable: true,
          });
          el.click = clickMock;
        }
        return el;
      }) as typeof document.createElement);

      component['downloadMergedPdf']({ id: 11 } as PatientRequest);

      expect(dialogOpenSpy).toHaveBeenCalledWith(LoadingComponent, {
        height: '200px',
        disableClose: true,
        autoFocus: false,
      });
      expect(downloadMergedPdfMock).toHaveBeenCalledWith(11);
      expect(createObjectURLMock).toHaveBeenCalledTimes(1);
      expect(downloadAttr).toBe('processo_11_completo.pdf');
      expect(clickMock).toHaveBeenCalledTimes(1);
      expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:http://localhost/processo-11');
      expect(loadingCloseMock).toHaveBeenCalledTimes(1);
    });

    it('deve fechar loading e registrar erro ao falhar downloadMergedPdf', () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      downloadMergedPdfMock.mockReturnValue(throwError(() => new Error('Erro PDF')));

      component['downloadMergedPdf']({ id: 11 } as PatientRequest);

      expect(loadingCloseMock).toHaveBeenCalledTimes(1);
      expect(errorSpy).toHaveBeenCalledWith(
        'Erro ao realizar o download do arquivo mesclado:',
        expect.any(Error)
      );
    });
  });

  describe('Ações da tabela', () => {
    const targetPayment = samplePayments[0];
    const targetRequest = targetPayment.patient_request as PatientRequest;

    beforeEach(async () => {
      await initPage();
      getPaymentsMock.mockClear();
      channelMock.postMessage.mockClear();
    });

    it('deve abrir modal sem refresh (patientRequestDetail) e não atualizar ao fechar', () => {
      component['patientRequestDetail'](targetRequest);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestDetailComponent,
        expect.objectContaining({
          width: '1000px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { patient_request: targetRequest },
        })
      );

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(getPaymentsMock).not.toHaveBeenCalled();
      expect(channelMock.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir modais com refresh e atualizar ao confirmar', () => {
      component['paymentUpdate'](targetPayment);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PaymentUpdateComponent,
        expect.objectContaining({
          width: '400px',
          data: { payment: targetPayment },
        })
      );

      component['paymentMemo'](targetPayment);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PaymentMemoComponent,
        expect.objectContaining({
          width: '800px',
          height: '800px',
          data: { payment: targetPayment },
        })
      );

      component['patientRequestUndo'](targetRequest);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestUndoComponent,
        expect.objectContaining({
          width: '500px',
          data: { patient_request: targetRequest },
        })
      );

      component['paymentArchive'](targetPayment);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PaymentArchiveComponent,
        expect.objectContaining({
          width: '400px',
          data: { payment: targetPayment },
        })
      );

      component['paymentHalted'](targetPayment);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PaymentHaltedComponent,
        expect.objectContaining({
          width: '400px',
          data: { payment: targetPayment },
        })
      );

      component['paymentMoveFromOthers'](targetPayment);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PaymentMoveFromOthersComponent,
        expect.objectContaining({
          width: '400px',
          data: { payment: targetPayment },
        })
      );

      component['paymentRequirement'](targetPayment);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PaymentRequirementComponent,
        expect.objectContaining({
          width: '500px',
          data: { payment: targetPayment },
        })
      );

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(getPaymentsMock).toHaveBeenCalledTimes(7);
      expect(channelMock.postMessage).toHaveBeenCalledTimes(7);
      expect(channelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('não deve atualizar quando modal com refresh for cancelado', () => {
      component['paymentUpdate'](targetPayment);
      afterClosed$.next(false);
      afterClosed$.complete();

      expect(getPaymentsMock).not.toHaveBeenCalled();
      expect(channelMock.postMessage).not.toHaveBeenCalled();
    });
  });
});