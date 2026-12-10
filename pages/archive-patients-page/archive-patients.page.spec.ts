// src/app/tfd/pages/archive-patients-page/archive-patients.page.spec.ts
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
import { PatientDetailComponent } from '../../components/patients/patient-detail/patient-detail.component';
import { PatientMoveFromArchiveComponent } from '../../components/patients/patient-move-from-archive/patient-move-from-archive.component';
import { PatientRequirementComponent } from '../../components/patients/patient-requirement/patient-requirement.component';
import { PatientCare } from '../../models/patient-care.model';
import { TfdUser } from '../../models/user.model';
import { AuthService } from '../../services/auth.service';
import { PatientService } from '../../services/patient.service';
import { ArchivePatientsPage } from './archive-patients.page';

class MockBroadcastChannel {
  name: string;
  onmessage: ((ev: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();

  constructor(name: string) {
    this.name = name;
  }
}

describe('ArchivePatientsPage', () => {
  let fixture: ComponentFixture<ArchivePatientsPage>;
  let component: ArchivePatientsPage;

  let channelMock: MockBroadcastChannel;
  let currentUserSignal: ReturnType<typeof signal<TfdUser | null>>;
  let getCurrentUserMock: ReturnType<typeof vi.fn>;
  let getArchivePatientsMock: ReturnType<typeof vi.fn>;
  let showMessageMock: ReturnType<typeof vi.fn>;
  let dialogOpenMock: ReturnType<typeof vi.fn>;
  let loadingCloseMock: ReturnType<typeof vi.fn>;
  let afterClosed$: Subject<unknown>;

  const longName = 'Maria Eduarda de Albuquerque Vasconcelos Cavalcanti';
  const truncatedLongName = `${longName.slice(0, 32)}...${longName.slice(-5)}`;

  const sampleArchivedPatients = [
    {
      id: 1,
      patient: {
        name: 'João Silva',
        cns: '123456789012345',
        document: '12345678901',
        document_type: 'CPF',
      },
      user: {
        professional: {
          name: 'Dra. Beatriz Almeida Santos',
        },
      },
    },
    {
      id: 2,
      patient: {
        name: longName,
      },
      user: {
        professional: {
          name: 'Roberto',
        },
      },
    },
    {
      id: 3,
      patient: {},
    },
  ] as unknown as PatientCare[];

  async function initPage(
    patientsStream$: Observable<PatientCare[] | null> = of(sampleArchivedPatients),
    userValue: TfdUser | null = {
      id: 1,
      roles: [
        {
          permissions: [
            { name: 'tfd/paciente arquivado listar' },
            { name: 'paciente desarquivar' },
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

    channelMock = new MockBroadcastChannel('tfd-patients-channel');
    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return channelMock;
      })
    );

    currentUserSignal = signal<TfdUser | null>(userValue);
    getCurrentUserMock = vi.fn(() => currentUserSignal());
    getArchivePatientsMock = vi.fn(() => patientsStream$);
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
        imports: [ArchivePatientsPage],
        providers: [
          provideRouter([]),
          {
            provide: PatientService,
            useValue: { getArchivePatients: getArchivePatientsMock },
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
      .overrideComponent(ArchivePatientsPage, {
        set: { template },
      })
      .overrideProvider(MatDialog, { useValue: { open: dialogOpenMock } })
      .compileComponents();

    fixture = TestBed.createComponent(ArchivePatientsPage);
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

  it('deve inicializar canal, carregar e mapear pacientes arquivados com loading e fechar ao destruir', async () => {
    await initPage();

    expect(component).toBeTruthy();
    expect(component['pageSize']).toBe(8);
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patients-channel');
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
        responsible: 'Dra. Santos',
      }),
      expect.objectContaining({
        id: 2,
        name: truncatedLongName,
        cns: '-',
        document: '-',
        document_type: '-',
        responsible: 'Roberto',
      }),
      expect.objectContaining({
        id: 3,
        name: '-',
        cns: '-',
        document: '-',
        document_type: '-',
        responsible: '-',
      }),
    ]);

    fixture.destroy();
    expect(loadingCloseMock).toHaveBeenCalledTimes(2);
    expect(channelMock.close).toHaveBeenCalledTimes(1);
  });

  it('deve vincular sort e paginator quando viewChild estiver presente e usar sortingDataAccessor', async () => {
    await initPage(
      of(sampleArchivedPatients),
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
      'Dra. Santos'
    );
    expect(component['archivedDataSource'].sortingDataAccessor(row, 'other')).toBe('');
  });

  it('deve recarregar pacientes arquivados sem loading ao receber "update" no BroadcastChannel', async () => {
    await initPage();
    getArchivePatientsMock.mockClear();
    dialogOpenMock.mockClear();
    getArchivePatientsMock.mockImplementation(() => of([sampleArchivedPatients[0]]));

    channelMock.onmessage?.({ data: 'ignorar' } as MessageEvent<string>);
    expect(getArchivePatientsMock).not.toHaveBeenCalled();

    channelMock.onmessage?.({ data: 'update' } as MessageEvent<string>);
    expect(getArchivePatientsMock).toHaveBeenCalledTimes(1);
    expect(dialogOpenMock).not.toHaveBeenCalled();
    expect(component['archivedDataSource'].data).toHaveLength(1);
  });

  it('deve manter tabela vazia quando getArchivePatients retornar null', async () => {
    await initPage(of(null));
    expect(component['archivedDataSource'].data).toEqual([]);
  });

  it('deve limpar tabela e exibir mensagem de erro customizada ou padrão quando getArchivePatients falhar', async () => {
    await initPage(
      throwError(() => ({ error: { message: 'Falha específica de arquivados' } }))
    );
    expect(component['archivedDataSource'].data).toEqual([]);
    expect(showMessageMock).toHaveBeenCalledWith('Falha específica de arquivados');

    await initPage(throwError(() => new Error('Erro genérico')));
    expect(showMessageMock).toHaveBeenCalledWith('Erro ao carregar pacientes arquivados.');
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

    expect(component['checkPermissions']('paciente arquivado listar')).toBe(false);
    expect(component['checkPermissions']('paciente desarquivar')).toBe(false);
    expect(component['checkPermissions']('paciente excluir')).toBe(true);

    currentUserSignal.set({ id: 1, roles: [] } as unknown as TfdUser);
    expect(component['checkPermissions']('paciente arquivado listar')).toBe(true);
  });

  describe('Ações da tabela', () => {
    const targetPatientCare = sampleArchivedPatients[0];

    beforeEach(async () => {
      await initPage();
      getArchivePatientsMock.mockClear();
      channelMock.postMessage.mockClear();
    });

    it('deve abrir modais que exigem refresh (moveFromArchive, requirement) e atualizar ao confirmar', () => {
      component['patientMoveFromArchive'](targetPatientCare);
      expect(dialogOpenMock).toHaveBeenCalledWith(
        PatientMoveFromArchiveComponent,
        expect.objectContaining({
          width: '400px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { patient_care: targetPatientCare },
        })
      );

      component['patientRequirement'](targetPatientCare);
      expect(dialogOpenMock).toHaveBeenCalledWith(
        PatientRequirementComponent,
        expect.objectContaining({
          width: '500px',
          height: 'auto',
          data: { patient_care: targetPatientCare },
        })
      );

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(getArchivePatientsMock).toHaveBeenCalledTimes(2);
      expect(channelMock.postMessage).toHaveBeenCalledTimes(2);
      expect(channelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('deve abrir modal sem refresh (detail) e não atualizar quando cancelado', () => {
      component['patientDetail'](targetPatientCare);
      expect(dialogOpenMock).toHaveBeenCalledWith(
        PatientDetailComponent,
        expect.objectContaining({
          width: '1200px',
          height: '700px',
          data: { patient_care: targetPatientCare },
        })
      );

      afterClosed$.next(true);

      component['patientMoveFromArchive'](targetPatientCare);
      afterClosed$.next(false);
      afterClosed$.complete();

      expect(getArchivePatientsMock).not.toHaveBeenCalled();
      expect(channelMock.postMessage).not.toHaveBeenCalled();
    });
  });
});