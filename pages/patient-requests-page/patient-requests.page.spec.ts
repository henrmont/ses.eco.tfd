// src/app/tfd/pages/patient-requests-page/patient-requests.page.spec.ts
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { MatSort } from '@angular/material/sort';
import { provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LoadingComponent } from '../../../core/components/loading-component/loading-component';
import { MessageService } from '../../../core/services/message.service';
import { PatientRequestArchiveComponent } from '../../components/patient-requests/patient-request-archive/patient-request-archive.component';
import { PatientRequestAttachmentsComponent } from '../../components/patient-requests/patient-request-attachments/patient-request-attachments.component';
import { PatientRequestDeleteComponent } from '../../components/patient-requests/patient-request-delete/patient-request-delete.component';
import { PatientRequestDetailComponent } from '../../components/patient-requests/patient-request-detail/patient-request-detail.component';
import { PatientRequestFinishBackComponent } from '../../components/patient-requests/patient-request-finish-back/patient-request-finish-back.component';
import { PatientRequestHaltedComponent } from '../../components/patient-requests/patient-request-halted/patient-request-halted.component';
import { PatientRequestMoveFromOthersComponent } from '../../components/patient-requests/patient-request-move-from-others/patient-request-move-from-others.component';
import { PatientRequestMoveFromProcessesComponent } from '../../components/patient-requests/patient-request-move-from-processes/patient-request-move-from-processes.component';
import { PatientRequestProcessComponent } from '../../components/patient-requests/patient-request-process/patient-request-process.component';
import { PatientRequestRequirementComponent } from '../../components/patient-requests/patient-request-requirement/patient-request-requirement.component';
import { PatientRequestUpdateComponent } from '../../components/patient-requests/patient-request-update/patient-request-update.component';
import { PatientRequest } from '../../models/patient-request.model';
import { TfdUser } from '../../models/user.model';
import { AuthService } from '../../services/auth.service';
import { PatientRequestService } from '../../services/patient-request.service';
import { PatientRequestsPage } from './patient-requests.page';

class MockBroadcastChannel {
  name: string;
  onmessage: ((ev: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();

  constructor(name: string) {
    this.name = name;
  }
}

describe('PatientRequestsPage', () => {
  let fixture: ComponentFixture<PatientRequestsPage>;
  let component: PatientRequestsPage;

  let channelMock: MockBroadcastChannel;
  let currentUserSignal: ReturnType<typeof signal<TfdUser | null>>;
  let getCurrentUserMock: ReturnType<typeof vi.fn>;
  let getPatientRequestsMock: ReturnType<typeof vi.fn>;
  let showMessageMock: ReturnType<typeof vi.fn>;
  let dialogOpenMock: ReturnType<typeof vi.fn>;
  let loadingCloseMock: ReturnType<typeof vi.fn>;
  let afterClosed$: Subject<unknown>;

  const longName = 'Maria Eduarda de Albuquerque Vasconcelos Cavalcanti';
  const truncatedLongName = `${longName.slice(0, 32)} ...${longName.slice(-5)}`;

  const samplePatientRequests = [
    {
      id: 1,
      owner: true,
      type: 'Agendamento',
      consultation_date: '2026-06-15',
      report: {
        patient_care: {
          patient: {
            name: 'João Silva',
            cns: '123456789012345',
          },
        },
      },
    },
    {
      id: 2,
      owner: true,
      type: null,
      consultation_date: null,
      report: {
        patient_care: {
          patient: {
            name: longName,
          },
        },
      },
    },
    {
      id: 3,
      owner: false,
      type: 'Entrada',
      consultation_date: '2026-07-10',
      report: {
        patient_care: {
          patient: {
            name: 'Carlos Souza',
            cns: '987654321098765',
          },
        },
      },
      owner_professional: {
        name: 'Dra. Beatriz Almeida Santos',
      },
    },
    {
      id: 4,
      owner: false,
      type: null,
      consultation_date: null,
      report: {},
      owner_professional: {
        name: 'Roberto',
      },
    },
  ] as unknown as PatientRequest[];

  async function initPage(
    requestsStream$: Observable<PatientRequest[] | null> = of(samplePatientRequests),
    userValue: TfdUser | null = {
      id: 1,
      roles: [
        {
          permissions: [
            { name: 'tfd/solicitação listar' },
            { name: 'solicitação editar' },
            { name: '' },
          ],
        },
        {},
      ],
    } as unknown as TfdUser,
    template = ''
  ): Promise<void> {
    loadingCloseMock = vi.fn();
    afterClosed$ = new Subject<unknown>();

    channelMock = new MockBroadcastChannel('tfd-patient-requests-channel');
    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return channelMock;
      })
    );

    currentUserSignal = signal<TfdUser | null>(userValue);
    getCurrentUserMock = vi.fn(() => currentUserSignal());
    getPatientRequestsMock = vi.fn(() => requestsStream$);
    showMessageMock = vi.fn();
    dialogOpenMock = vi.fn((comp: unknown) => {
      if (comp === LoadingComponent) {
        return { close: loadingCloseMock };
      }
      return {
        afterClosed: () => afterClosed$.asObservable(),
      };
    });

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestsPage],
        providers: [
          provideRouter([]),
          {
            provide: PatientRequestService,
            useValue: { getPatientRequests: getPatientRequestsMock },
          },
          {
            provide: AuthService,
            useValue: {
              currentUser: currentUserSignal,
              getCurrentUser: getCurrentUserMock,
            },
          },
          { provide: MessageService, useValue: { showMessage: showMessageMock } },
          { provide: MatDialog, useValue: { open: dialogOpenMock } },
        ],
      })
      .overrideComponent(PatientRequestsPage, {
        set: { template },
      })
      .overrideProvider(MatDialog, { useValue: { open: dialogOpenMock } })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestsPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
    TestBed.flushEffects();
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    fixture?.destroy();
    afterClosed$?.complete();
    vi.unstubAllGlobals();
  });

  it('deve inicializar canal, carregar e mapear solicitações (owner e others) com loading e fechar ao destruir', async () => {
    await initPage();

    expect(component).toBeTruthy();
    expect(component['pageSize']).toBe(8);
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patient-requests-channel');
    expect(dialogOpenMock).toHaveBeenCalledWith(LoadingComponent, {
      height: '200px',
      disableClose: true,
      autoFocus: false,
    });
    expect(loadingCloseMock).toHaveBeenCalledTimes(1);

    expect(component['ownerDataSource'].data).toEqual([
      expect.objectContaining({
        id: 1,
        name: 'João Silva',
        cns: '123456789012345',
      }),
      expect.objectContaining({
        id: 2,
        name: truncatedLongName,
        cns: '-',
      }),
    ]);

    expect(component['othersDataSource'].data).toEqual([
      expect.objectContaining({
        id: 3,
        name: 'Carlos Souza',
        cns: '987654321098765',
        responsible: 'Dra. Santos',
        fullResponsible: 'Dra. Beatriz Almeida Santos',
      }),
      expect.objectContaining({
        id: 4,
        name: '-',
        cns: '-',
        responsible: 'Roberto',
        fullResponsible: 'Roberto',
      }),
    ]);

    fixture.destroy();
    expect(loadingCloseMock).toHaveBeenCalledTimes(2);
    expect(channelMock.close).toHaveBeenCalledTimes(1);
  });

  it('deve vincular sort e paginator de owner e others quando viewChild estiver presente e usar sortingDataAccessor', async () => {
    await initPage(
      of(samplePatientRequests),
      undefined,
      '<div matSort #ownerSort="matSort"></div><mat-paginator #ownerPaginator></mat-paginator><div matSort #othersSort="matSort"></div><mat-paginator #othersPaginator></mat-paginator>'
    );

    expect(component['ownerDataSource'].sort).toBeInstanceOf(MatSort);
    expect(component['ownerDataSource'].paginator).toBeInstanceOf(MatPaginator);
    expect(component['othersDataSource'].sort).toBeInstanceOf(MatSort);
    expect(component['othersDataSource'].paginator).toBeInstanceOf(MatPaginator);

    const ownerRow = component['ownerDataSource'].data[0];
    expect(component['ownerDataSource'].sortingDataAccessor(ownerRow, 'name')).toBe('João Silva');
    expect(component['ownerDataSource'].sortingDataAccessor(ownerRow, 'cns')).toBe(
      '123456789012345'
    );
    expect(component['ownerDataSource'].sortingDataAccessor(ownerRow, 'type')).toBe('Agendamento');
    expect(component['ownerDataSource'].sortingDataAccessor(ownerRow, 'consultation_date')).toBe(
      '2026-06-15'
    );
    expect(component['ownerDataSource'].sortingDataAccessor(ownerRow, 'other')).toBe('');

    const ownerEmptyRow = component['ownerDataSource'].data[1];
    expect(component['ownerDataSource'].sortingDataAccessor(ownerEmptyRow, 'type')).toBe('');
    expect(
      component['ownerDataSource'].sortingDataAccessor(ownerEmptyRow, 'consultation_date')
    ).toBe('');

    const othersRow = component['othersDataSource'].data[0];
    expect(component['othersDataSource'].sortingDataAccessor(othersRow, 'name')).toBe(
      'Carlos Souza'
    );
    expect(component['othersDataSource'].sortingDataAccessor(othersRow, 'cns')).toBe(
      '987654321098765'
    );
    expect(component['othersDataSource'].sortingDataAccessor(othersRow, 'type')).toBe('Entrada');
    expect(component['othersDataSource'].sortingDataAccessor(othersRow, 'consultation_date')).toBe(
      '2026-07-10'
    );
    expect(component['othersDataSource'].sortingDataAccessor(othersRow, 'responsible')).toBe(
      'Dra. Santos'
    );
    expect(component['othersDataSource'].sortingDataAccessor(othersRow, 'other')).toBe('');

    const othersEmptyRow = component['othersDataSource'].data[1];
    expect(component['othersDataSource'].sortingDataAccessor(othersEmptyRow, 'type')).toBe('');
    expect(
      component['othersDataSource'].sortingDataAccessor(othersEmptyRow, 'consultation_date')
    ).toBe('');
  });

  it('deve recarregar solicitações sem loading ao receber "update" no BroadcastChannel', async () => {
    await initPage();
    getPatientRequestsMock.mockClear();
    dialogOpenMock.mockClear();
    getPatientRequestsMock.mockImplementation(() => of([samplePatientRequests[0]]));

    channelMock.onmessage?.({ data: 'ignorar' } as MessageEvent<string>);
    expect(getPatientRequestsMock).not.toHaveBeenCalled();

    channelMock.onmessage?.({ data: 'update' } as MessageEvent<string>);
    expect(getPatientRequestsMock).toHaveBeenCalledTimes(1);
    expect(dialogOpenMock).not.toHaveBeenCalled();
    expect(component['ownerDataSource'].data).toHaveLength(1);
    expect(component['othersDataSource'].data).toHaveLength(0);
  });

  it('deve manter tabelas vazias quando getPatientRequests retornar null', async () => {
    await initPage(of(null));
    expect(component['ownerDataSource'].data).toEqual([]);
    expect(component['othersDataSource'].data).toEqual([]);
  });

  it('deve limpar tabelas e exibir mensagem de erro customizada ou padrão quando getPatientRequests falhar', async () => {
    await initPage(
      throwError(() => ({ error: { message: 'Falha específica de solicitações' } }))
    );
    expect(component['ownerDataSource'].data).toEqual([]);
    expect(component['othersDataSource'].data).toEqual([]);
    expect(showMessageMock).toHaveBeenCalledWith('Falha específica de solicitações');

    await initPage(throwError(() => new Error('Erro genérico')));
    expect(showMessageMock).toHaveBeenCalledWith('Erro ao carregar solicitações de pacientes.');
  });

  it('deve filtrar ownerDataSource e othersDataSource, chamar firstPage quando houver paginator e avaliar permissões', async () => {
    await initPage();

    component['applyOwnerFilter']({
      target: { value: '  JOÃO  ' },
    } as unknown as Event);
    expect(component['ownerDataSource'].filter).toBe('joão');

    component['applyOthersFilter']({
      target: { value: '  CARLOS  ' },
    } as unknown as Event);
    expect(component['othersDataSource'].filter).toBe('carlos');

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
      target: { value: '  MARIA  ' },
    } as unknown as Event);
    component['applyOthersFilter']({
      target: { value: '  ROBERTO  ' },
    } as unknown as Event);

    expect(component['ownerDataSource'].filter).toBe('maria');
    expect(component['othersDataSource'].filter).toBe('roberto');
    expect(ownerPaginatorMock.firstPage).toHaveBeenCalledTimes(1);
    expect(othersPaginatorMock.firstPage).toHaveBeenCalledTimes(1);

    expect(component['checkPermissions']('solicitação listar')).toBe(false);
    expect(component['checkPermissions']('solicitação editar')).toBe(false);
    expect(component['checkPermissions']('solicitação excluir')).toBe(true);

    currentUserSignal.set({ id: 1, roles: [] } as unknown as TfdUser);
    expect(component['checkPermissions']('solicitação listar')).toBe(true);
  });

  describe('Ações da tabela', () => {
    const targetRequest = samplePatientRequests[0];

    beforeEach(async () => {
      await initPage();
      getPatientRequestsMock.mockClear();
      channelMock.postMessage.mockClear();
    });

    it('deve abrir modais que exigem refresh (halted, archive, update, delete, process, moveFromProcesses, moveFromOthers, finishBack, requirement) e atualizar ao confirmar', () => {
      component['patientRequestHalted'](targetRequest);
      expect(dialogOpenMock).toHaveBeenCalledWith(
        PatientRequestHaltedComponent,
        expect.objectContaining({
          width: '400px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { patient_request: targetRequest },
        })
      );

      component['patientRequestArchive'](targetRequest);
      expect(dialogOpenMock).toHaveBeenCalledWith(
        PatientRequestArchiveComponent,
        expect.objectContaining({
          width: '400px',
          height: 'auto',
          data: { patient_request: targetRequest },
        })
      );

      component['patientRequestUpdate'](targetRequest);
      expect(dialogOpenMock).toHaveBeenCalledWith(
        PatientRequestUpdateComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          data: { patient_request: targetRequest },
        })
      );

      component['patientRequestDelete'](targetRequest);
      expect(dialogOpenMock).toHaveBeenCalledWith(
        PatientRequestDeleteComponent,
        expect.objectContaining({
          width: '400px',
          height: 'auto',
          data: { patient_request: targetRequest },
        })
      );

      component['patientRequestProcess'](targetRequest);
      expect(dialogOpenMock).toHaveBeenCalledWith(
        PatientRequestProcessComponent,
        expect.objectContaining({
          width: '500px',
          height: 'auto',
          data: { patient_request: targetRequest },
        })
      );

      component['patientRequestMoveFromProcesses'](targetRequest);
      expect(dialogOpenMock).toHaveBeenCalledWith(
        PatientRequestMoveFromProcessesComponent,
        expect.objectContaining({
          width: '400px',
          height: 'auto',
          data: { patient_request: targetRequest },
        })
      );

      component['patientRequestMoveFromOthers'](targetRequest);
      expect(dialogOpenMock).toHaveBeenCalledWith(
        PatientRequestMoveFromOthersComponent,
        expect.objectContaining({
          width: '400px',
          height: 'auto',
          data: { patient_request: targetRequest },
        })
      );

      component['patientRequestFinishBack'](targetRequest);
      expect(dialogOpenMock).toHaveBeenCalledWith(
        PatientRequestFinishBackComponent,
        expect.objectContaining({
          width: '400px',
          height: 'auto',
          data: { patient_request: targetRequest },
        })
      );

      component['patientRequestRequirement'](targetRequest);
      expect(dialogOpenMock).toHaveBeenCalledWith(
        PatientRequestRequirementComponent,
        expect.objectContaining({
          width: '500px',
          height: 'auto',
          data: { patient_request: targetRequest },
        })
      );

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(getPatientRequestsMock).toHaveBeenCalledTimes(9);
      expect(channelMock.postMessage).toHaveBeenCalledTimes(9);
      expect(channelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('deve abrir modais sem refresh (detail, attachments) e não atualizar quando cancelado', () => {
      component['patientRequestDetail'](targetRequest);
      expect(dialogOpenMock).toHaveBeenCalledWith(
        PatientRequestDetailComponent,
        expect.objectContaining({
          width: '1000px',
          height: 'auto',
          data: { patient_request: targetRequest },
        })
      );

      component['patientRequestAttachments'](targetRequest);
      expect(dialogOpenMock).toHaveBeenCalledWith(
        PatientRequestAttachmentsComponent,
        expect.objectContaining({
          width: '600px',
          height: 'auto',
          data: { patient_request: targetRequest },
        })
      );

      afterClosed$.next(true);

      component['patientRequestUpdate'](targetRequest);
      afterClosed$.next(false);
      afterClosed$.complete();

      expect(getPatientRequestsMock).not.toHaveBeenCalled();
      expect(channelMock.postMessage).not.toHaveBeenCalled();
    });
  });
});