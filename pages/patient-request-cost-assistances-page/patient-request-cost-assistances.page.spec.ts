// src/app/tfd/pages/patient-request-cost-assistances-page/patient-request-cost-assistances.page.spec.ts
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PatientRequestCostAssistancesPage } from './patient-request-cost-assistances.page';
import { LoadingComponent } from '../../../core/components/loading-component/loading-component';
import { PatientRequestArchiveComponent } from '../../components/patient-request-cost-assistances/patient-request-archive/patient-request-archive.component';
import { PatientRequestCostAssistancesComponent } from '../../components/patient-request-cost-assistances/patient-request-cost-assistances/patient-request-cost-assistances.component';
import { PatientRequestFinishBackComponent } from '../../components/patient-request-cost-assistances/patient-request-finish-back/patient-request-finish-back.component';
import { PatientRequestHaltedComponent } from '../../components/patient-request-cost-assistances/patient-request-halted/patient-request-halted.component';
import { PatientRequestHistoryComponent } from '../../components/patient-request-cost-assistances/patient-request-history/patient-request-history.component';
import { PatientRequestMoveFromOthersComponent } from '../../components/patient-request-cost-assistances/patient-request-move-from-others/patient-request-move-from-others.component';
import { PatientRequestProcessComponent } from '../../components/patient-request-cost-assistances/patient-request-process/patient-request-process.component';
import { PatientRequestRequirementComponent } from '../../components/patient-request-cost-assistances/patient-request-requirement/patient-request-requirement.component';
import { PatientRequestUndoComponent } from '../../components/patient-request-cost-assistances/patient-request-undo/patient-request-undo.component';
import { PatientRequestAttachmentsComponent } from '../../components/patient-requests/patient-request-attachments/patient-request-attachments.component';
import { PatientRequestDetailComponent } from '../../components/patient-requests/patient-request-detail/patient-request-detail.component';
import { PatientRequest } from '../../models/patient-request.model';
import { TfdUser } from '../../models/user.model';
import { AuthService } from '../../services/auth.service';
import { PatientRequestCostAssistanceService } from '../../services/patient-request-cost-assistance.service';

class MockBroadcastChannel {
  name: string;
  onmessage: ((ev: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();

  constructor(name: string) {
    this.name = name;
  }
}

describe('PatientRequestCostAssistancesPage', () => {
  let fixture: ComponentFixture<PatientRequestCostAssistancesPage>;
  let component: PatientRequestCostAssistancesPage;

  let channelMock: MockBroadcastChannel;
  let currentUserSignal: ReturnType<typeof signal<TfdUser | null>>;
  let getPatientRequestsMock: ReturnType<typeof vi.fn>;
  let dialogOpenSpy: ReturnType<typeof vi.spyOn>;
  let loadingCloseMock: ReturnType<typeof vi.fn>;
  let afterClosed$: Subject<unknown>;

  const longPatientName = 'Maria Fernanda de Albuquerque Vasconcelos Cavalcanti';
  const truncatedLongName = `${longPatientName.slice(0, 32)} ...${longPatientName.slice(-5)}`;

  const sampleRoles = [
    {
      permissions: [
        { name: 'tfd/ajudas listar' },
        { name: 'ajudas emitir' },
        { name: '' },
      ],
    },
    {},
  ];

  const sampleUser = {
    id: 1,
    roles: sampleRoles,
  } as unknown as TfdUser;

  const sampleRequests = [
    {
      id: 1,
      cost_assistance: { id: 10 },
      medical_status: true,
      social_status: true,
      owner_professional: { name: 'Responsável Ajuda' },
      report: {
        patient_care: {
          patient: {
            name: longPatientName,
            cns: '123456789012345',
          },
        },
      },
    },
    {
      id: 2,
      cost_assistance: null,
      medical_status: true,
      social_status: false,
      owner_professional: { name: 'Helena Cristina Almeida' },
      report: {
        patient_care: {
          patient: {
            name: 'João Silva',
            cns: '987654321098765',
          },
        },
      },
    },
    {
      id: 3,
      cost_assistance: undefined,
      medical_status: false,
      social_status: false,
      owner_professional: { name: 'Coordenação' },
      report: {},
    },
    {
      id: 4,
      cost_assistance: { id: 12 },
      medical_status: false,
      social_status: true,
      owner_professional: { name: 'Beatriz' },
      report: {
        patient_care: {
          patient: {
            name: 'Ana',
          },
        },
      },
    },
  ] as unknown as PatientRequest[];

  async function initPage(
    requestsStream$: Observable<PatientRequest[] | null> = of(sampleRequests),
    userValue: TfdUser | null = sampleUser
  ): Promise<void> {
    fixture?.destroy();
    vi.restoreAllMocks();

    loadingCloseMock = vi.fn();
    afterClosed$ = new Subject<unknown>();

    channelMock = new MockBroadcastChannel('tfd-cost-assistances-channel');
    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return channelMock;
      })
    );

    currentUserSignal = signal<TfdUser | null>(userValue);
    getPatientRequestsMock = vi.fn(() => requestsStream$);

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestCostAssistancesPage],
        providers: [
          provideRouter([]),
          {
            provide: PatientRequestCostAssistanceService,
            useValue: { getPatientRequests: getPatientRequestsMock },
          },
          { provide: AuthService, useValue: { currentUser: currentUserSignal } },
        ],
      })
      .overrideComponent(PatientRequestCostAssistancesPage, {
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

    fixture = TestBed.createComponent(PatientRequestCostAssistancesPage);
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

  it('deve inicializar canal, carregar e separar solicitações de ajuda de custo (owner e others) com loading e fechar canal ao destruir', async () => {
    await initPage();

    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-cost-assistances-channel');
    expect(getPatientRequestsMock).toHaveBeenCalledTimes(1);
    expect(dialogOpenSpy).toHaveBeenCalledWith(LoadingComponent, {
      height: '200px',
      disableClose: true,
      autoFocus: false,
    });
    expect(loadingCloseMock).toHaveBeenCalledTimes(1);

    expect(component['ownerDataSource'].data).toEqual([
      expect.objectContaining({
        id: 1,
        name: truncatedLongName,
        cns: '123456789012345',
      }),
      expect.objectContaining({
        id: 4,
        name: 'Ana',
        cns: '-',
      }),
    ]);

    expect(component['othersDataSource'].data).toEqual([
      expect.objectContaining({
        id: 2,
        name: 'João Silva',
        cns: '987654321098765',
        responsible: 'Helena Almeida',
      }),
      expect.objectContaining({
        id: 3,
        name: '-',
        cns: '-',
        responsible: 'Coordenação',
      }),
    ]);

    fixture.destroy();
    expect(loadingCloseMock).toHaveBeenCalledTimes(2);
    expect(channelMock.close).toHaveBeenCalledTimes(1);
  });

  it('deve recarregar solicitações sem loading ao receber "update" no BroadcastChannel', async () => {
    await initPage();
    getPatientRequestsMock.mockClear();
    dialogOpenSpy.mockClear();
    getPatientRequestsMock.mockImplementation(() => of([sampleRequests[0]]));

    channelMock.onmessage?.({ data: 'ignorar' } as MessageEvent<string>);
    expect(getPatientRequestsMock).not.toHaveBeenCalled();

    channelMock.onmessage?.({ data: 'update' } as MessageEvent<string>);
    expect(getPatientRequestsMock).toHaveBeenCalledTimes(1);
    expect(dialogOpenSpy).not.toHaveBeenCalled();
    expect(component['ownerDataSource'].data).toHaveLength(1);
    expect(component['othersDataSource'].data).toHaveLength(0);
  });

  it('deve manter ownerDataSource e othersDataSource vazios quando getPatientRequests retornar null ou falhar', async () => {
    await initPage(of(null));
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

    expect(component['checkPermissions']('ajudas listar')).toBe(false);
    expect(component['checkPermissions']('ajudas emitir')).toBe(false);
    expect(component['checkPermissions']('ajudas excluir')).toBe(true);

    expect(component['checkStatus'](sampleRequests[0])).toBe(true);
    expect(component['checkStatus'](sampleRequests[1])).toBe(false);

    currentUserSignal.set({ id: 1, roles: [] } as unknown as TfdUser);
    expect(component['checkPermissions']('ajudas listar')).toBe(true);
  });

  describe('Ações da tabela', () => {
    const targetRequest = sampleRequests[0];

    beforeEach(async () => {
      await initPage();
      getPatientRequestsMock.mockClear();
      channelMock.postMessage.mockClear();
    });

    it('deve abrir modais sem refresh (detail, attachments, history) e não atualizar ao fechar', () => {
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

      component['patientRequestAttachments'](targetRequest);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestAttachmentsComponent,
        expect.objectContaining({
          width: '600px',
          height: 'auto',
          data: { patient_request: targetRequest },
        })
      );

      component['patientRequestHistory'](targetRequest);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestHistoryComponent,
        expect.objectContaining({
          width: '1000px',
          height: 'auto',
          data: { patient_request: targetRequest },
        })
      );

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(getPatientRequestsMock).not.toHaveBeenCalled();
      expect(channelMock.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir modais com refresh e atualizar ao confirmar', () => {
      component['patientRequestCostAssistances'](targetRequest);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestCostAssistancesComponent,
        expect.objectContaining({
          width: '1200px',
          data: { patient_request: targetRequest, roles: sampleRoles },
        })
      );

      component['patientRequestArchive'](targetRequest);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestArchiveComponent,
        expect.objectContaining({
          width: '400px',
          data: { patient_request: targetRequest },
        })
      );

      component['patientRequestHalted'](targetRequest);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestHaltedComponent,
        expect.objectContaining({
          width: '400px',
          data: { patient_request: targetRequest },
        })
      );

      component['patientRequestFinishBack'](targetRequest);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestFinishBackComponent,
        expect.objectContaining({
          width: '400px',
          data: { patient_request: targetRequest },
        })
      );

      component['patientRequestMoveFromOthers'](targetRequest);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestMoveFromOthersComponent,
        expect.objectContaining({
          width: '400px',
          data: { patient_request: targetRequest },
        })
      );

      component['patientRequestProcessToPayment'](targetRequest);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestProcessComponent,
        expect.objectContaining({
          width: '800px',
          data: { patient_request: targetRequest },
        })
      );

      component['patientRequestRequirement'](targetRequest);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestRequirementComponent,
        expect.objectContaining({
          width: '500px',
          data: { patient_request: targetRequest },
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

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(getPatientRequestsMock).toHaveBeenCalledTimes(8);
      expect(channelMock.postMessage).toHaveBeenCalledTimes(8);
      expect(channelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('não deve atualizar quando modal com refresh for cancelado', () => {
      component['patientRequestCostAssistances'](targetRequest);
      afterClosed$.next(false);
      afterClosed$.complete();

      expect(getPatientRequestsMock).not.toHaveBeenCalled();
      expect(channelMock.postMessage).not.toHaveBeenCalled();
    });
  });
});