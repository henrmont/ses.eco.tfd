import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestOpinionsComponent,
  PatientRequestOpinionDialogData,
} from './patient-request-opinions.component';
import { Role } from '../../../../core/models/role.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestOpinion } from '../../../models/patient-request-opinion.model';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestOpinionService } from '../../../services/patient-request-opinion.service';
import { PatientRequestOpinionCreateComponent } from '../patient-request-opinion-create/patient-request-opinion-create.component';
import { PatientRequestOpinionDeleteComponent } from '../patient-request-opinion-delete/patient-request-opinion-delete.component';
import { PatientRequestOpinionDetailComponent } from '../patient-request-opinion-detail/patient-request-opinion-detail.component';
import { PatientRequestOpinionUpdateComponent } from '../patient-request-opinion-update/patient-request-opinion-update.component';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
}

describe('PatientRequestOpinionsComponent', () => {
  let component: PatientRequestOpinionsComponent;
  let fixture: ComponentFixture<PatientRequestOpinionsComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let dialogOpenSpy: ReturnType<typeof vi.spyOn>;
  let afterClosedSubject: Subject<unknown>;

  let opinionServiceMock: {
    getOpinions: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };

  const mockOpinions: PatientRequestOpinion[] = [
    { id: 1, name: 'Parecer 1', is_approved: true } as unknown as PatientRequestOpinion,
    { id: 2, name: 'Parecer 2', is_approved: false } as unknown as PatientRequestOpinion,
  ];

  const defaultDialogData: PatientRequestOpinionDialogData = {
    type: 'medical',
    patient_request: { id: 64 } as unknown as PatientRequest,
    roles: [
      {
        permissions: [{ name: 'tfd/parecer criar' }],
      },
    ] as unknown as Role[],
  };

  async function createComponent(
    dialogData: PatientRequestOpinionDialogData | null = defaultDialogData
  ): Promise<void> {
    afterClosedSubject = new Subject<unknown>();
    dialogOpenSpy = vi.spyOn(MatDialog.prototype, 'open').mockReturnValue({
      afterClosed: () => afterClosedSubject.asObservable(),
    } as never);

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestOpinionsComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestOpinionService, useValue: opinionServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestOpinionsComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestOpinionsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    broadcastChannelMock = new MockBroadcastChannel();
    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return broadcastChannelMock;
      })
    );

    opinionServiceMock = {
      getOpinions: vi.fn().mockReturnValue(of(mockOpinions)),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    await createComponent();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, configurar canal, carregar pareceres e expor estado inicial', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-opinions-channel');
    expect(component['displayedColumns']).toEqual(['name', 'owner', 'is_approved', 'actions']);
    expect(component['areaType']()).toBe('medical');
    expect(opinionServiceMock.getOpinions).toHaveBeenCalledWith('medical', 64);
    expect(component['dataSource'].data).toEqual(mockOpinions);
    expect(component['isLoading']()).toBe(false);
    expect(typeof broadcastChannelMock.onmessage).toBe('function');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Permissões (checkPermissions)', () => {
    it('deve retornar false quando a permissão existir e true quando ausente ou roles vazio', async () => {
      expect(component['checkPermissions']('tfd/parecer criar')).toBe(false);
      expect(component['checkPermissions']('tfd/parecer deletar')).toBe(true);

      await createComponent({
        type: 'medical',
        patient_request: { id: 64 } as unknown as PatientRequest,
        roles: [],
      });
      expect(component['checkPermissions']('tfd/parecer criar')).toBe(true);

      await createComponent(null);
      expect(component['checkPermissions']('tfd/parecer criar')).toBe(true);
    });
  });

  describe('Carregamento de Pareceres e BroadcastChannel', () => {
    it('deve encerrar isLoading sem chamar serviço quando patient_request.id ou type forem inválidos', async () => {
      opinionServiceMock.getOpinions.mockClear();

      await createComponent(null);
      expect(component['isLoading']()).toBe(false);
      expect(component['areaType']()).toBeNull();
      expect(opinionServiceMock.getOpinions).not.toHaveBeenCalled();

      await createComponent({
        type: 'medical',
      });
      expect(component['isLoading']()).toBe(false);
      expect(opinionServiceMock.getOpinions).not.toHaveBeenCalled();
    });

    it('deve gerenciar isLoading durante busca inicial e tratar resposta nula ou erro', async () => {
      const pending$ = new Subject<PatientRequestOpinion[]>();
      opinionServiceMock.getOpinions.mockReturnValue(pending$.asObservable());

      await createComponent();
      expect(component['isLoading']()).toBe(true);

      pending$.next(mockOpinions);
      pending$.complete();
      fixture.detectChanges();

      expect(component['isLoading']()).toBe(false);
      expect(component['dataSource'].data).toEqual(mockOpinions);

      opinionServiceMock.getOpinions.mockReturnValueOnce(
        of(null as unknown as PatientRequestOpinion[])
      );
      await createComponent();
      expect(component['dataSource'].data).toEqual([]);

      opinionServiceMock.getOpinions.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Falha ao buscar pareceres.' } }))
      );
      await createComponent();
      expect(component['dataSource'].data).toEqual([]);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Falha ao buscar pareceres.');

      opinionServiceMock.getOpinions.mockReturnValueOnce(throwError(() => new Error('Erro rede')));
      await createComponent();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Não foi possível carregar os pareceres da solicitação.'
      );
    });

    it('deve recarregar pareceres sem loading quando receber "update" no BroadcastChannel', () => {
      opinionServiceMock.getOpinions.mockClear();
      const updatedOpinions = [{ id: 3, name: 'Novo Parecer' }] as unknown as PatientRequestOpinion[];
      opinionServiceMock.getOpinions.mockReturnValue(of(updatedOpinions));

      broadcastChannelMock.onmessage?.({ data: 'ignore' } as MessageEvent<string>);
      expect(opinionServiceMock.getOpinions).not.toHaveBeenCalled();

      broadcastChannelMock.onmessage?.({ data: 'update' } as MessageEvent<string>);
      expect(opinionServiceMock.getOpinions).toHaveBeenCalledWith('medical', 64);
      expect(component['isLoading']()).toBe(false);
      expect(component['dataSource'].data).toEqual(updatedOpinions);
    });
  });

  describe('Dialogs e Atualização Pós-Fechamento', () => {
    it('deve abrir dialog de criação e atualizar lista + canal quando fechado com truthy', () => {
      opinionServiceMock.getOpinions.mockClear();
      broadcastChannelMock.postMessage.mockClear();

      component['opinionCreate']();

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestOpinionCreateComponent,
        expect.objectContaining({
          width: '1200px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          data: {
            patient_request: defaultDialogData.patient_request,
            type: 'medical',
          },
        })
      );

      afterClosedSubject.next(true);
      expect(opinionServiceMock.getOpinions).toHaveBeenCalledWith('medical', 64);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('não deve atualizar lista nem canal quando dialog fechar com falsy ou requiresRefresh for false', () => {
      opinionServiceMock.getOpinions.mockClear();
      broadcastChannelMock.postMessage.mockClear();

      const opinion = { id: 10 } as unknown as PatientRequestOpinion;
      component['opinionDetail'](opinion);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientRequestOpinionDetailComponent,
        expect.objectContaining({
          width: '1200px',
          height: 'auto',
          data: { opinion, type: 'medical' },
        })
      );

      afterClosedSubject.next(true);
      expect(opinionServiceMock.getOpinions).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();

      component['opinionCreate']();
      afterClosedSubject.next(false);
      expect(opinionServiceMock.getOpinions).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir dialogs de edição e exclusão com os parâmetros esperados', () => {
      const opinion = { id: 15 } as unknown as PatientRequestOpinion;

      component['opinionUpdate'](opinion);
      expect(dialogOpenSpy).toHaveBeenLastCalledWith(
        PatientRequestOpinionUpdateComponent,
        expect.objectContaining({
          width: '1200px',
          height: 'auto',
          data: { opinion, type: 'medical' },
        })
      );

      component['opinionDelete'](opinion);
      expect(dialogOpenSpy).toHaveBeenLastCalledWith(
        PatientRequestOpinionDeleteComponent,
        expect.objectContaining({
          width: '400px',
          height: 'auto',
          data: { opinion, type: 'medical' },
        })
      );
    });
  });
});