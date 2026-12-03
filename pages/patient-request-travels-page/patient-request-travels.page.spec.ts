// src/app/tfd/pages/patient-request-travels-page/patient-request-travels.page.spec.ts
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PatientRequestTravelsPage } from './patient-request-travels.page';
import { LoadingComponent } from '../../../core/components/loading-component/loading-component';
import { PatientEscortsComponent } from '../../components/patients/patient-escorts/patient-escorts.component';
import { PatientRequestArchiveComponent } from '../../components/patient-request-travels/patient-request-archive/patient-request-archive.component';
import { PatientRequestFinishBackComponent } from '../../components/patient-request-travels/patient-request-finish-back/patient-request-finish-back.component';
import { PatientRequestHaltedComponent } from '../../components/patient-request-travels/patient-request-halted/patient-request-halted.component';
import { PatientRequestMoveFromOthersComponent } from '../../components/patient-request-travels/patient-request-move-from-others/patient-request-move-from-others.component';
import { PatientRequestRequirementComponent } from '../../components/patient-request-travels/patient-request-requirement/patient-request-requirement.component';
import { PatientRequestTravelsComponent } from '../../components/patient-request-travels/patient-request-travels/patient-request-travels.component';
import { PatientRequestUndoComponent } from '../../components/patient-request-travels/patient-request-undo/patient-request-undo.component';
import { PatientRequestAttachmentsComponent } from '../../components/patient-requests/patient-request-attachments/patient-request-attachments.component';
import { PatientRequestDetailComponent } from '../../components/patient-requests/patient-request-detail/patient-request-detail.component';
import { PatientRequest } from '../../models/patient-request.model';
import { TfdUser } from '../../models/user.model';
import { AuthService } from '../../services/auth.service';
import { PatientRequestTravelService } from '../../services/patient-request-travel.service';

class MockBroadcastChannel {
  name: string;
  onmessage: ((ev: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();

  constructor(name: string) {
    this.name = name;
  }
}

describe('PatientRequestTravelsPage', () => {
  let fixture: ComponentFixture<PatientRequestTravelsPage>;
  let component: PatientRequestTravelsPage;

  let channelMock: MockBroadcastChannel;
  let currentUserSignal: ReturnType<typeof signal<TfdUser | null>>;
  let getPatientRequestsMock: ReturnType<typeof vi.fn>;
  let dialogOpenSpy: ReturnType<typeof vi.spyOn>;
  let loadingCloseMock: ReturnType<typeof vi.fn>;
  let afterClosed$: Subject<unknown>;

  const longPatientName = 'Maria Fernanda de Albuquerque Vasconcelos Cavalcanti';
  const truncatedLongName = `${longPatientName.slice(0, 32)} ...${longPatientName.slice(-5)}`;

  const sampleCare = { id: 77 };

  const sampleRoles = [
    {
      permissions: [
        { name: 'tfd/viagens listar' },
        { name: 'viagens emitir' },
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
      travel: { id: 10 },
      medical_status: true,
      social_status: true,
      owner_professional: { name: 'Responsável Viagem' },
      report: {
        patient_care: {
          ...sampleCare,
          patient: {
            name: longPatientName,
            cns: '123456789012345',
          },
        },
      },
    },
    {
      id: 2,
      travel: null,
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
      travel: undefined,
      medical_status: false,
      social_status: false,
      owner_professional: { name: 'Coordenação' },
      report: {},
    },
    {
      id: 4,
      travel: { id: 12 },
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

    channelMock = new MockBroadcastChannel('tfd-travels-channel');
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
        imports: [PatientRequestTravelsPage],
        providers: [
          provideRouter([]),
          {
            provide: PatientRequestTravelService,
            useValue: { getPatientRequests: getPatientRequestsMock },
          },
          { provide: AuthService, useValue: { currentUser: currentUserSignal } },
        ],
      })
      .overrideComponent(PatientRequestTravelsPage, {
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

    fixture = TestBed.createComponent(PatientRequestTravelsPage);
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

  it('deve inicializar canal, carregar e separar solicitações de viagem (owner e others) com loading e fechar canal ao destruir', async () => {
    await initPage();

    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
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

    expect(component['checkPermissions']('viagens listar')).toBe(false);
    expect(component['checkPermissions']('viagens emitir')).toBe(false);
    expect(component['checkPermissions']('viagens excluir')).toBe(true);

    expect(component['checkStatus'](sampleRequests[0])).toBe(true);
    expect(component['checkStatus'](sampleRequests[1])).toBe(false);

    currentUserSignal.set({ id: 1, roles: [] } as unknown as TfdUser);
    expect(component['checkPermissions']('viagens listar')).toBe(true);
  });

  describe('Ações da tabela', () => {
    const targetRequest = sampleRequests[0];

    beforeEach(async () => {
      await initPage();
      getPatientRequestsMock.mockClear();
      channelMock.postMessage.mockClear();
    });

    it('deve abrir modais sem refresh (detail, attachments, escorts) e não atualizar ao fechar', () => {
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

      component['patientEscorts'](targetRequest);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientEscortsComponent,
        expect.objectContaining({
          width: '1200px',
          height: 'auto',
          data: { patient_care: targetRequest.report?.patient_care },
        })
      );

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(getPatientRequestsMock).not.toHaveBeenCalled();
      expect(channelMock.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir modais com refresh e atualizar ao confirmar', () => {
      component['patientRequestTravels'](targetRequest);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestTravelsComponent,
        expect.objectContaining({
          width: '1200px',
          data: { patient_request: targetRequest, roles: sampleRoles },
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

      component['patientRequestUndo'](targetRequest);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestUndoComponent,
        expect.objectContaining({
          width: '500px',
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

      component['patientRequestArchive'](targetRequest);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestArchiveComponent,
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

      component['patientRequestRequirement'](targetRequest);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestRequirementComponent,
        expect.objectContaining({
          width: '500px',
          data: { patient_request: targetRequest },
        })
      );

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(getPatientRequestsMock).toHaveBeenCalledTimes(7);
      expect(channelMock.postMessage).toHaveBeenCalledTimes(7);
      expect(channelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('não deve atualizar quando modal com refresh for cancelado', () => {
      component['patientRequestTravels'](targetRequest);
      afterClosed$.next(false);
      afterClosed$.complete();

      expect(getPatientRequestsMock).not.toHaveBeenCalled();
      expect(channelMock.postMessage).not.toHaveBeenCalled();
    });
  });
});