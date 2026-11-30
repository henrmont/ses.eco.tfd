import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ArchivePatientRequestSocialOpinionsPage } from './archive-patient-request-social-opinions.page';
import { LoadingComponent } from '../../../core/components/loading-component/loading-component';
import { PatientRequestMoveFromArchiveComponent } from '../../components/patient-request-opinions/patient-request-move-from-archive/patient-request-move-from-archive.component';
import { PatientRequestRequirementComponent } from '../../components/patient-request-opinions/patient-request-requirement/patient-request-requirement.component';
import { PatientRequestDetailComponent } from '../../components/patient-requests/patient-request-detail/patient-request-detail.component';
import { PatientRequest } from '../../models/patient-request.model';
import { TfdUser } from '../../models/user.model';
import { AuthService } from '../../services/auth.service';
import { PatientRequestOpinionService } from '../../services/patient-request-opinion.service';

class MockBroadcastChannel {
  name: string;
  onmessage: ((ev: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();

  constructor(name: string) {
    this.name = name;
  }
}

describe('ArchivePatientRequestSocialOpinionsPage', () => {
  let fixture: ComponentFixture<ArchivePatientRequestSocialOpinionsPage>;
  let component: ArchivePatientRequestSocialOpinionsPage;

  let channelMock: MockBroadcastChannel;
  let currentUserSignal: ReturnType<typeof signal<TfdUser | null>>;
  let getArchivePatientRequestsMock: ReturnType<typeof vi.fn>;
  let dialogOpenMock: ReturnType<typeof vi.fn>;
  let loadingCloseMock: ReturnType<typeof vi.fn>;
  let afterClosed$: Subject<unknown>;

  const longPatientName = 'Maria Fernanda de Albuquerque Vasconcelos Cavalcanti';
  const truncatedLongName = `${longPatientName.slice(0, 32)} ...${longPatientName.slice(-5)}`;

  const sampleArchivedRequests = [
    {
      id: 1,
      report: {
        patient_care: {
          patient: {
            name: longPatientName,
            cns: '123456789012345',
            document: '12345678901',
          },
        },
      },
      social_professional: {
        name: 'Helena Cristina Almeida',
      },
    },
    {
      id: 2,
      report: {
        patient_care: {
          patient: {
            name: 'João Silva',
            cns: '987654321098765',
            document: '98765432109',
          },
        },
      },
      social_professional: {
        name: 'Serviço Social',
      },
    },
    {
      id: 3,
      report: {},
    },
  ] as unknown as PatientRequest[];

  async function initPage(
    requestsStream$: Observable<PatientRequest[] | null> = of(sampleArchivedRequests),
    userValue: TfdUser | null = {
      id: 1,
      roles: [
        {
          permissions: [
            { name: 'tfd/parecer social arquivado listar' },
            { name: 'parecer social arquivado mover' },
            { name: '' },
          ],
        },
        {},
      ],
    } as unknown as TfdUser
  ): Promise<void> {
    loadingCloseMock = vi.fn();
    afterClosed$ = new Subject<unknown>();

    channelMock = new MockBroadcastChannel('tfd-opinions-channel');
    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return channelMock;
      })
    );

    currentUserSignal = signal<TfdUser | null>(userValue);
    getArchivePatientRequestsMock = vi.fn(() => requestsStream$);
    dialogOpenMock = vi.fn((comp: unknown) => {
      if (comp === LoadingComponent) {
        return { close: loadingCloseMock };
      }
      return {
        afterClosed: () => afterClosed$.asObservable(),
      };
    });

    await TestBed.configureTestingModule({
      imports: [ArchivePatientRequestSocialOpinionsPage],
      providers: [
        provideRouter([]),
        {
          provide: PatientRequestOpinionService,
          useValue: { getArchivePatientRequests: getArchivePatientRequestsMock },
        },
        { provide: AuthService, useValue: { currentUser: currentUserSignal } },
        { provide: MatDialog, useValue: { open: dialogOpenMock } },
      ],
    })
      .overrideComponent(ArchivePatientRequestSocialOpinionsPage, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(ArchivePatientRequestSocialOpinionsPage);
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
  });

  it('deve inicializar canal, carregar e mapear solicitações arquivadas sociais com loading e fechar canal ao destruir', async () => {
    await initPage();

    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-opinions-channel');
    expect(dialogOpenMock).toHaveBeenCalledWith(LoadingComponent, {
      height: '200px',
      disableClose: true,
      autoFocus: false,
    });
    expect(loadingCloseMock).toHaveBeenCalledTimes(1);
    expect(getArchivePatientRequestsMock).toHaveBeenCalledWith('social');

    expect(component['archivedDataSource'].data).toEqual([
      expect.objectContaining({
        id: 1,
        name: truncatedLongName,
        cns: '123456789012345',
        document: '12345678901',
        responsible: 'Helena Almeida',
      }),
      expect.objectContaining({
        id: 2,
        name: 'João Silva',
        cns: '987654321098765',
        document: '98765432109',
        responsible: 'Serviço Social',
      }),
      expect.objectContaining({
        id: 3,
        name: '-',
        cns: '-',
        document: '-',
        responsible: '-',
      }),
    ]);

    fixture.destroy();
    expect(loadingCloseMock).toHaveBeenCalledTimes(2);
    expect(channelMock.close).toHaveBeenCalledTimes(1);
  });

  it('deve recarregar solicitações arquivadas sem loading ao receber "update" no BroadcastChannel', async () => {
    await initPage();
    getArchivePatientRequestsMock.mockClear();
    dialogOpenMock.mockClear();
    getArchivePatientRequestsMock.mockImplementation(() => of([sampleArchivedRequests[1]]));

    channelMock.onmessage?.({ data: 'ignorar' } as MessageEvent<string>);
    expect(getArchivePatientRequestsMock).not.toHaveBeenCalled();

    channelMock.onmessage?.({ data: 'update' } as MessageEvent<string>);
    expect(getArchivePatientRequestsMock).toHaveBeenCalledTimes(1);
    expect(getArchivePatientRequestsMock).toHaveBeenCalledWith('social');
    expect(dialogOpenMock).not.toHaveBeenCalled();
    expect(component['archivedDataSource'].data).toHaveLength(1);
  });

  it('deve manter archivedDataSource vazio quando getArchivePatientRequests retornar null', async () => {
    await initPage(of(null));
    expect(component['archivedDataSource'].data).toEqual([]);
  });

  it('deve manter archivedDataSource vazio quando getArchivePatientRequests falhar', async () => {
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

    expect(component['checkPermissions']('parecer social arquivado listar')).toBe(false);
    expect(component['checkPermissions']('parecer social arquivado mover')).toBe(false);
    expect(component['checkPermissions']('parecer social arquivado excluir')).toBe(true);

    currentUserSignal.set({ id: 1, roles: [] } as unknown as TfdUser);
    expect(component['checkPermissions']('parecer social arquivado listar')).toBe(true);
  });

  describe('Ações da tabela', () => {
    const targetRequest = sampleArchivedRequests[0];

    beforeEach(async () => {
      await initPage();
      getArchivePatientRequestsMock.mockClear();
      channelMock.postMessage.mockClear();
    });

    it('deve abrir modal de detalhe sem atualizar ao fechar', () => {
      component['patientRequestDetail'](targetRequest);
      expect(dialogOpenMock).toHaveBeenCalledWith(
        PatientRequestDetailComponent,
        expect.objectContaining({
          width: '1000px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { type: 'social', patient_request: targetRequest },
        })
      );

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(getArchivePatientRequestsMock).not.toHaveBeenCalled();
      expect(channelMock.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir modais com refresh (moveFromArchive em 400px e requirement em 500px) e atualizar ao confirmar', () => {
      component['patientRequestMoveFromArchive'](targetRequest);
      expect(dialogOpenMock).toHaveBeenCalledWith(
        PatientRequestMoveFromArchiveComponent,
        expect.objectContaining({
          width: '400px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { type: 'social', patient_request: targetRequest },
        })
      );

      component['patientRequestRequirement'](targetRequest);
      expect(dialogOpenMock).toHaveBeenCalledWith(
        PatientRequestRequirementComponent,
        expect.objectContaining({
          width: '500px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { type: 'social', patient_request: targetRequest },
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