// src/app/tfd/pages/archive-payments-page/archive-payments.page.spec.ts
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ArchivePaymentsPage } from './archive-payments.page';
import { LoadingComponent } from '../../../core/components/loading-component/loading-component';
import { PatientRequestDetailComponent } from '../../components/patient-requests/patient-request-detail/patient-request-detail.component';
import { PaymentMoveFromArchiveComponent } from '../../components/payments/payment-move-from-archive/payment-move-from-archive.component';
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

describe('ArchivePaymentsPage', () => {
  let fixture: ComponentFixture<ArchivePaymentsPage>;
  let component: ArchivePaymentsPage;

  let channelMock: MockBroadcastChannel;
  let currentUserSignal: ReturnType<typeof signal<TfdUser | null>>;
  let getArchivePaymentsMock: ReturnType<typeof vi.fn>;
  let dialogOpenSpy: ReturnType<typeof vi.spyOn>;
  let loadingCloseMock: ReturnType<typeof vi.fn>;
  let afterClosed$: Subject<unknown>;

  const longPatientName = 'Maria Fernanda de Albuquerque Vasconcelos Cavalcanti';
  const truncatedLongName = `${longPatientName.slice(0, 32)} ...${longPatientName.slice(-5)}`;

  const sampleBudget = { id: 99, amount: 50000 } as unknown as BudgetAllocation;

  const sampleRoles = [
    {
      permissions: [
        { name: 'tfd/pagamentos arquivados listar' },
        { name: 'pagamentos desarquivar' },
        { name: '' },
      ],
    },
    {},
  ];

  const sampleUser = {
    id: 1,
    roles: sampleRoles,
  } as unknown as TfdUser;

  const sampleArchivedPayments = [
    {
      id: 201,
      payment_professional: { name: 'Helena Cristina Almeida' },
      patient_request: {
        id: 21,
        type: 'Tratamento',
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
      id: 202,
      payment_professional: { name: 'Coordenação' },
      patient_request: {
        id: 22,
        report: {},
      },
    },
    {
      id: 203,
      payment_professional: undefined,
      patient_request: {
        id: 23,
        type: 'Consulta',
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
  ] as unknown as Payment[];

  const sampleResponse: PaymentsListResponse = {
    payments: sampleArchivedPayments,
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
    getArchivePaymentsMock = vi.fn(() => paymentsStream$);

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [ArchivePaymentsPage],
        providers: [
          provideRouter([]),
          {
            provide: PaymentService,
            useValue: { getArchivePayments: getArchivePaymentsMock },
          },
          { provide: AuthService, useValue: { currentUser: currentUserSignal } },
        ],
      })
      .overrideComponent(ArchivePaymentsPage, {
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

    fixture = TestBed.createComponent(ArchivePaymentsPage);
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

  it('deve inicializar canal, carregar pagamentos arquivados com loading, formatar campos e fechar canal/loading ao destruir', async () => {
    await initPage();

    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-payments-channel');
    expect(getArchivePaymentsMock).toHaveBeenCalledTimes(1);
    expect(dialogOpenSpy).toHaveBeenCalledWith(LoadingComponent, {
      height: '200px',
      disableClose: true,
      autoFocus: false,
    });
    expect(loadingCloseMock).toHaveBeenCalledTimes(1);

    expect(component['archivedDataSource'].data).toEqual([
      expect.objectContaining({
        id: 201,
        name: truncatedLongName,
        cns: '123456789012345',
        type: 'Tratamento',
        responsible: 'Helena Almeida',
        budget_allocation: sampleBudget,
      }),
      expect.objectContaining({
        id: 202,
        name: '-',
        cns: '-',
        type: '-',
        responsible: 'Coordenação',
        budget_allocation: sampleBudget,
      }),
      expect.objectContaining({
        id: 203,
        name: 'João Silva',
        cns: '987654321098765',
        type: 'Consulta',
        responsible: '-',
        budget_allocation: sampleBudget,
      }),
    ]);

    fixture.destroy();
    expect(loadingCloseMock).toHaveBeenCalledTimes(2);
    expect(channelMock.close).toHaveBeenCalledTimes(1);
  });

  it('deve recarregar pagamentos arquivados sem loading ao receber "update" no BroadcastChannel', async () => {
    await initPage();
    getArchivePaymentsMock.mockClear();
    dialogOpenSpy.mockClear();
    getArchivePaymentsMock.mockImplementation(() =>
      of({ payments: [sampleArchivedPayments[0]] } as unknown as PaymentsListResponse)
    );

    channelMock.onmessage?.({ data: 'ignorar' } as MessageEvent<string>);
    expect(getArchivePaymentsMock).not.toHaveBeenCalled();

    channelMock.onmessage?.({ data: 'update' } as MessageEvent<string>);
    expect(getArchivePaymentsMock).toHaveBeenCalledTimes(1);
    expect(dialogOpenSpy).not.toHaveBeenCalled();
    expect(component['archivedDataSource'].data).toHaveLength(1);
  });

  it('deve manter archivedDataSource vazio quando response for vazio ou falhar', async () => {
    await initPage(of({} as PaymentsListResponse));
    expect(component['archivedDataSource'].data).toEqual([]);

    await initPage(throwError(() => new Error('Falha na API')));
    expect(component['archivedDataSource'].data).toEqual([]);
  });

  it('deve filtrar tabela, chamar firstPage no paginator e avaliar permissões', async () => {
    await initPage();

    const paginatorMock = {
      firstPage: vi.fn(),
      page: of(),
      _change: of(),
      initialized: of(),
    } as unknown as MatPaginator;

    component['archivedDataSource'].paginator = paginatorMock;

    component['applyFilter']({
      target: { value: '  MARIA FERNANDA  ' },
    } as unknown as Event);

    expect(component['archivedDataSource'].filter).toBe('maria fernanda');
    expect(paginatorMock.firstPage).toHaveBeenCalledTimes(1);

    expect(component['checkPermissions']('pagamentos arquivados listar')).toBe(false);
    expect(component['checkPermissions']('pagamentos desarquivar')).toBe(false);
    expect(component['checkPermissions']('pagamentos excluir')).toBe(true);

    currentUserSignal.set({ id: 1, roles: [] } as unknown as TfdUser);
    expect(component['checkPermissions']('pagamentos arquivados listar')).toBe(true);
  });

  describe('Ações da tabela', () => {
    const targetPayment = sampleArchivedPayments[0];
    const targetRequest = targetPayment.patient_request as PatientRequest;

    beforeEach(async () => {
      await initPage();
      getArchivePaymentsMock.mockClear();
      channelMock.postMessage.mockClear();
    });

    it('deve abrir showPatientRequest sem refresh e não atualizar ao fechar', () => {
      component['showPatientRequest'](targetRequest);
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

      expect(getArchivePaymentsMock).not.toHaveBeenCalled();
      expect(channelMock.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir movePaymentFromArchive com refresh e atualizar ao confirmar', () => {
      component['movePaymentFromArchive'](targetPayment);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PaymentMoveFromArchiveComponent,
        expect.objectContaining({
          width: '400px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { payment: targetPayment },
        })
      );

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(getArchivePaymentsMock).toHaveBeenCalledTimes(1);
      expect(channelMock.postMessage).toHaveBeenCalledTimes(1);
      expect(channelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('não deve atualizar quando movePaymentFromArchive for cancelado', () => {
      component['movePaymentFromArchive'](targetPayment);
      afterClosed$.next(false);
      afterClosed$.complete();

      expect(getArchivePaymentsMock).not.toHaveBeenCalled();
      expect(channelMock.postMessage).not.toHaveBeenCalled();
    });
  });
});