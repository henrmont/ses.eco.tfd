// src/app/tfd/pages/archive-patient-request-social-opinions-page/archive-patient-request-social-opinions.page.spec.ts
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
import { PatientRequestMoveFromArchiveComponent } from '../../components/patient-request-opinions/patient-request-move-from-archive/patient-request-move-from-archive.component';
import { PatientRequestRequirementComponent } from '../../components/patient-request-opinions/patient-request-requirement/patient-request-requirement.component';
import { PatientRequestDetailComponent } from '../../components/patient-requests/patient-request-detail/patient-request-detail.component';
import { PatientRequest } from '../../models/patient-request.model';
import { TfdUser } from '../../models/user.model';
import { AuthService } from '../../services/auth.service';
import { PatientRequestOpinionService } from '../../services/patient-request-opinion.service';
import { ArchivePatientRequestSocialOpinionsPage } from './archive-patient-request-social-opinions.page';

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
  let getCurrentUserMock: ReturnType<typeof vi.fn>;
  let getArchivePatientRequestsMock: ReturnType<typeof vi.fn>;
  let showMessageMock: ReturnType<typeof vi.fn>;
  let dialogOpenMock: ReturnType<typeof vi.fn>;
  let loadingCloseMock: ReturnType<typeof vi.fn>;
  let afterClosed$: Subject<unknown>;

  const longName = 'Maria Eduarda de Albuquerque Vasconcelos Cavalcanti';
  const truncatedLongName = `${longName.slice(0, 32)}...${longName.slice(-5)}`;

  const sampleArchivedRequests = [
    {
      id: 1,
      social_professional: { name: 'Ana Assistente Social Silva' },
      report: {
        patient_care: {
          patient: {
            name: 'João Silva',
            cns: '123456789012345',
            document: '12345678901',
            document_type: 'CPF',
          },
        },
      },
    },
    {
      id: 2,
      social_professional: { name: 'Roberto' },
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
            { name: 'parecer social arquivado desarquivar' },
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

    channelMock = new MockBroadcastChannel('tfd-opinions-channel');
    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return channelMock;
      })
    );

    currentUserSignal = signal<TfdUser | null>(userValue);
    getCurrentUserMock = vi.fn(() => currentUserSignal());
    getArchivePatientRequestsMock = vi.fn(() => requestsStream$);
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
        imports: [ArchivePatientRequestSocialOpinionsPage],
        providers: [
          provideRouter([]),
          {
            provide: PatientRequestOpinionService,
            useValue: { getArchivePatientRequests: getArchivePatientRequestsMock },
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
      .overrideComponent(ArchivePatientRequestSocialOpinionsPage, {
        set: { template },
      })
      .overrideProvider(MatDialog, { useValue: { open: dialogOpenMock } })
      .compileComponents();

    fixture = TestBed.createComponent(ArchivePatientRequestSocialOpinionsPage);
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

  it('deve inicializar canal, carregar e mapear solicitações arquivadas sociais com loading e fechar ao destruir', async () => {
    await initPage();

    expect(component).toBeTruthy();
    expect(component['pageSize']).toBe(8);
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-opinions-channel');
    expect(getArchivePatientRequestsMock).toHaveBeenCalledWith('social');
    expect(dialogOpenMock).toHaveBeenCalledWith(LoadingComponent, {
      height: '200px',
      disableClose: true,
      autoFocus: false,
    });
    expect(loadingCloseMock).toHaveBeenCalledTimes(1);

    expect(component['archivedDataSource'].data).toEqual([
      expect.objectContaining({
        id: 1,
        name: 'João Silva',
        cns: '123456789012345',
        document: '12345678901',
        document_type: 'CPF',
        responsible: 'Ana Silva',
        fullResponsible: 'Ana Assistente Social Silva',
      }),
      expect.objectContaining({
        id: 2,
        name: truncatedLongName,
        cns: '-',
        document: '-',
        document_type: '-',
        responsible: 'Roberto',
        fullResponsible: 'Roberto',
      }),
      expect.objectContaining({
        id: 3,
        name: '-',
        cns: '-',
        document: '-',
        document_type: '-',
        responsible: '-',
        fullResponsible: '-',
      }),
    ]);

    fixture.destroy();
    expect(loadingCloseMock).toHaveBeenCalledTimes(2);
    expect(channelMock.close).toHaveBeenCalledTimes(1);
  });

  it('deve vincular sort e paginator quando viewChild estiver presente e usar sortingDataAccessor', async () => {
    await initPage(
      of(sampleArchivedRequests),
      undefined,
      '<div matSort #archiveSort="matSort"></div><mat-paginator #archivePaginator></mat-paginator>'
    );

    expect(component['archivedDataSource'].sort).toBeInstanceOf(MatSort);
    expect(component['archivedDataSource'].paginator).toBeInstanceOf(MatPaginator);

    const row = component['archivedDataSource'].data[0];
    expect(component['archivedDataSource'].sortingDataAccessor(row, 'name')).toBe('João Silva');
    expect(component['archivedDataSource'].sortingDataAccessor(row, 'cns')).toBe(
      '123456789012345'
    );
    expect(component['archivedDataSource'].sortingDataAccessor(row, 'document')).toBe(
      '12345678901'
    );
    expect(component['archivedDataSource'].sortingDataAccessor(row, 'responsible')).toBe(
      'Ana Silva'
    );
    expect(component['archivedDataSource'].sortingDataAccessor(row, 'other')).toBe('');
  });

  it('deve recarregar solicitações arquivadas sem loading ao receber "update" no BroadcastChannel', async () => {
    await initPage();
    getArchivePatientRequestsMock.mockClear();
    dialogOpenMock.mockClear();
    getArchivePatientRequestsMock.mockImplementation(() => of([sampleArchivedRequests[0]]));

    channelMock.onmessage?.({ data: 'ignorar' } as MessageEvent<string>);
    expect(getArchivePatientRequestsMock).not.toHaveBeenCalled();

    channelMock.onmessage?.({ data: 'update' } as MessageEvent<string>);
    expect(getArchivePatientRequestsMock).toHaveBeenCalledTimes(1);
    expect(dialogOpenMock).not.toHaveBeenCalled();
    expect(component['archivedDataSource'].data).toHaveLength(1);
  });

  it('deve manter tabela vazia quando getArchivePatientRequests retornar null', async () => {
    await initPage(of(null));
    expect(component['archivedDataSource'].data).toEqual([]);
  });

  it('deve limpar tabela e exibir mensagem de erro customizada ou padrão quando getArchivePatientRequests falhar', async () => {
    await initPage(
      throwError(() => ({ error: { message: 'Falha específica ao buscar arquivados sociais' } }))
    );
    expect(component['archivedDataSource'].data).toEqual([]);
    expect(showMessageMock).toHaveBeenCalledWith('Falha específica ao buscar arquivados sociais');

    await initPage(throwError(() => new Error('Erro genérico')));
    expect(showMessageMock).toHaveBeenCalledWith(
      'Erro ao carregar solicitações arquivadas de parecer social.'
    );
  });

  it('deve filtrar archivedDataSource, chamar firstPage quando houver paginator e avaliar permissões', async () => {
    await initPage();

    component['applyFilter']({
      target: { value: '  JOÃO  ' },
    } as unknown as Event);
    expect(component['archivedDataSource'].filter).toBe('joão');

    const paginatorMock = {
      firstPage: vi.fn(),
      page: of(),
      _change: of(),
      initialized: of(),
    } as unknown as MatPaginator;
    component['archivedDataSource'].paginator = paginatorMock;

    component['applyFilter']({
      target: { value: '  MARIA  ' },
    } as unknown as Event);

    expect(component['archivedDataSource'].filter).toBe('maria');
    expect(paginatorMock.firstPage).toHaveBeenCalledTimes(1);

    expect(component['checkPermissions']('parecer social arquivado listar')).toBe(false);
    expect(component['checkPermissions']('parecer social arquivado desarquivar')).toBe(false);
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

    it('deve abrir modais que exigem refresh (moveFromArchive, requirement) e atualizar ao confirmar', () => {
      component['patientRequestMoveFromArchive'](targetRequest);
      expect(dialogOpenMock).toHaveBeenCalledWith(
        PatientRequestMoveFromArchiveComponent,
        expect.objectContaining({
          width: '400px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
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
          data: { type: 'social', patient_request: targetRequest },
        })
      );

      afterClosed$.next(false);
      expect(getArchivePatientRequestsMock).not.toHaveBeenCalled();
      expect(channelMock.postMessage).not.toHaveBeenCalled();

      afterClosed$.next(true);
      expect(getArchivePatientRequestsMock).toHaveBeenCalledTimes(2);
      expect(channelMock.postMessage).toHaveBeenCalledTimes(2);
      expect(channelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('deve abrir modal sem refresh (detail) e não disparar recarga ao fechar', () => {
      component['patientRequestDetail'](targetRequest);
      expect(dialogOpenMock).toHaveBeenCalledWith(
        PatientRequestDetailComponent,
        expect.objectContaining({
          width: '1000px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          data: { type: 'social', patient_request: targetRequest },
        })
      );

      afterClosed$.next(true);
      expect(getArchivePatientRequestsMock).not.toHaveBeenCalled();
      expect(channelMock.postMessage).not.toHaveBeenCalled();
    });
  });
});