// src/app/tfd/pages/archive-patient-request-accountabilities-page/archive-patient-request-accountabilities.page.spec.ts
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ArchivePatientRequestAccountabilitiesPage } from './archive-patient-request-accountabilities.page';
import { LoadingComponent } from '../../../core/components/loading-component/loading-component';
import { PatientRequestMoveFromArchiveComponent } from '../../components/patient-request-accountabilities/patient-request-move-from-archive/patient-request-move-from-archive.component';
import { PatientRequestRequirementComponent } from '../../components/patient-request-accountabilities/patient-request-requirement/patient-request-requirement.component';
import { PatientRequestDetailComponent } from '../../components/patient-requests/patient-request-detail/patient-request-detail.component';
import { PatientRequest } from '../../models/patient-request.model';
import { TfdUser } from '../../models/user.model';
import { AuthService } from '../../services/auth.service';
import { PatientRequestAccountabilityService } from '../../services/patient-request-accountability.service';

class MockBroadcastChannel {
  name: string;
  onmessage: ((ev: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();

  constructor(name: string) {
    this.name = name;
  }
}

describe('ArchivePatientRequestAccountabilitiesPage', () => {
  let fixture: ComponentFixture<ArchivePatientRequestAccountabilitiesPage>;
  let component: ArchivePatientRequestAccountabilitiesPage;

  let channelMock: MockBroadcastChannel;
  let currentUserSignal: ReturnType<typeof signal<TfdUser | null>>;
  let getArchivePatientRequestsMock: ReturnType<typeof vi.fn>;
  let dialogOpenSpy: ReturnType<typeof vi.spyOn>;
  let loadingCloseMock: ReturnType<typeof vi.fn>;
  let afterClosed$: Subject<unknown>;

  const longPatientName = 'Maria Fernanda de Albuquerque Vasconcelos Cavalcanti';
  const truncatedLongName = `${longPatientName.slice(0, 32)} ...${longPatientName.slice(-5)}`;

  const sampleRoles = [
    {
      permissions: [
        { name: 'tfd/prestacoes arquivo listar' },
        { name: 'prestacoes desarquivar' },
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
      type: 'Tratamento',
      accountability_professional: { name: 'Ana Paula Ferreira Souza' },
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
      type: undefined,
      accountability_professional: { name: 'Carlos' },
      report: {},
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

    channelMock = new MockBroadcastChannel('tfd-accountabilities-channel');
    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return channelMock;
      })
    );

    currentUserSignal = signal<TfdUser | null>(userValue);
    getArchivePatientRequestsMock = vi.fn(() => requestsStream$);

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [ArchivePatientRequestAccountabilitiesPage],
        providers: [
          provideRouter([]),
          {
            provide: PatientRequestAccountabilityService,
            useValue: { getArchivePatientRequests: getArchivePatientRequestsMock },
          },
          { provide: AuthService, useValue: { currentUser: currentUserSignal } },
        ],
      })
      .overrideComponent(ArchivePatientRequestAccountabilitiesPage, {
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

    fixture = TestBed.createComponent(ArchivePatientRequestAccountabilitiesPage);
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

  it('deve inicializar canal, carregar solicitações arquivadas com loading e fechar canal ao destruir', async () => {
    await initPage();

    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-accountabilities-channel');
    expect(getArchivePatientRequestsMock).toHaveBeenCalledTimes(1);
    expect(dialogOpenSpy).toHaveBeenCalledWith(LoadingComponent, {
      height: '200px',
      disableClose: true,
      autoFocus: false,
    });
    expect(loadingCloseMock).toHaveBeenCalledTimes(1);

    expect(component['archivedDataSource'].data).toEqual([
      expect.objectContaining({
        id: 1,
        name: truncatedLongName,
        cns: '123456789012345',
        type: 'Tratamento',
        responsible: 'Ana Souza',
      }),
      expect.objectContaining({
        id: 2,
        name: '-',
        cns: '-',
        type: '-',
        responsible: 'Carlos',
      }),
    ]);

    fixture.destroy();
    expect(loadingCloseMock).toHaveBeenCalledTimes(2);
    expect(channelMock.close).toHaveBeenCalledTimes(1);
  });

  it('deve recarregar solicitações arquivadas sem loading ao receber "update" no BroadcastChannel', async () => {
    await initPage();
    getArchivePatientRequestsMock.mockClear();
    dialogOpenSpy.mockClear();
    getArchivePatientRequestsMock.mockImplementation(() => of([sampleRequests[0]]));

    channelMock.onmessage?.({ data: 'ignorar' } as MessageEvent<string>);
    expect(getArchivePatientRequestsMock).not.toHaveBeenCalled();

    channelMock.onmessage?.({ data: 'update' } as MessageEvent<string>);
    expect(getArchivePatientRequestsMock).toHaveBeenCalledTimes(1);
    expect(dialogOpenSpy).not.toHaveBeenCalled();
    expect(component['archivedDataSource'].data).toHaveLength(1);
  });

  it('deve manter archivedDataSource vazio quando getArchivePatientRequests retornar null ou falhar', async () => {
    await initPage(of(null));
    expect(component['archivedDataSource'].data).toEqual([]);

    await initPage(throwError(() => new Error('Falha na API')));
    expect(component['archivedDataSource'].data).toEqual([]);
  });

  it('deve filtrar archivedDataSource, chamar firstPage no paginator e avaliar permissões', async () => {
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

    expect(component['checkPermissions']('prestacoes arquivo listar')).toBe(false);
    expect(component['checkPermissions']('prestacoes desarquivar')).toBe(false);
    expect(component['checkPermissions']('prestacoes excluir')).toBe(true);

    currentUserSignal.set({ id: 1, roles: [] } as unknown as TfdUser);
    expect(component['checkPermissions']('prestacoes arquivo listar')).toBe(true);
  });

  describe('Ações da tabela', () => {
    const targetRequest = sampleRequests[0];

    beforeEach(async () => {
      await initPage();
      getArchivePatientRequestsMock.mockClear();
      channelMock.postMessage.mockClear();
    });

    it('deve abrir modal detail sem refresh e não atualizar ao fechar', () => {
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

      expect(getArchivePatientRequestsMock).not.toHaveBeenCalled();
      expect(channelMock.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir modais com refresh (moveFromArchive, requirement) e atualizar ao confirmar', () => {
      component['patientRequestMoveFromArchive'](targetRequest);
      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestMoveFromArchiveComponent,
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

      expect(getArchivePatientRequestsMock).toHaveBeenCalledTimes(2);
      expect(channelMock.postMessage).toHaveBeenCalledTimes(2);
      expect(channelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('não deve atualizar quando modal com refresh for cancelado', () => {
      component['patientRequestMoveFromArchive'](targetRequest);
      afterClosed$.next(false);
      afterClosed$.complete();

      expect(getArchivePatientRequestsMock).not.toHaveBeenCalled();
      expect(channelMock.postMessage).not.toHaveBeenCalled();
    });
  });
});