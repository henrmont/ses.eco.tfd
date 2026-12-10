// src/app/tfd/components/patient-request-opinions/patient-request-opinions/patient-request-opinions.component.spec.ts
import { Overlay } from '@angular/cdk/overlay';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Role } from '../../../../core/models/role.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestOpinion } from '../../../models/patient-request-opinion.model';
import { PatientRequest } from '../../../models/patient-request.model';
import {
  OpinionAreaType,
  PatientRequestOpinionService,
} from '../../../services/patient-request-opinion.service';
import { PatientRequestOpinionCreateComponent } from '../patient-request-opinion-create/patient-request-opinion-create.component';
import { PatientRequestOpinionDeleteComponent } from '../patient-request-opinion-delete/patient-request-opinion-delete.component';
import { PatientRequestOpinionDetailComponent } from '../patient-request-opinion-detail/patient-request-opinion-detail.component';
import { PatientRequestOpinionUpdateComponent } from '../patient-request-opinion-update/patient-request-opinion-update.component';
import { PatientRequestOpinionsComponent } from './patient-request-opinions.component';

type PatientRequestOpinionDialogData = {
  opinion?: PatientRequestOpinion;
  patient_request?: PatientRequest;
  roles?: Role[];
  type?: OpinionAreaType;
};

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestOpinionsComponent', () => {
  let component: PatientRequestOpinionsComponent;
  let fixture: ComponentFixture<PatientRequestOpinionsComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let opinionServiceMock: {
    getOpinions: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogMock: {
    open: ReturnType<typeof vi.fn>;
  };
  let overlayMock: {
    scrollStrategies: {
      noop: ReturnType<typeof vi.fn>;
    };
  };
  let noopStrategyMock: unknown;

  async function createComponent(
    dialogData: PatientRequestOpinionDialogData | null = null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestOpinionsComponent],
        providers: [
          { provide: PatientRequestOpinionService, useValue: opinionServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialog, useValue: dialogMock },
          { provide: Overlay, useValue: overlayMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideProvider(MatDialog, { useValue: dialogMock })
      .overrideProvider(Overlay, { useValue: overlayMock })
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
      getOpinions: vi.fn().mockReturnValue(of([])),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogMock = {
      open: vi.fn().mockReturnValue({
        afterClosed: () => of(undefined),
      }),
    };

    noopStrategyMock = { type: 'noop-strategy' };
    overlayMock = {
      scrollStrategies: {
        noop: vi.fn(() => noopStrategyMock),
      },
    };

    await createComponent();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir BroadcastChannel e encerrar loading sem chamar serviço quando dados faltam', async () => {
    expect(component).toBeTruthy();
    expect(component['isLoading']()).toBe(false);
    expect(component['areaType']()).toBeNull();
    expect(component['dataSource'].data).toEqual([]);
    expect(component['displayedColumns']).toEqual([
      'name',
      'owner',
      'is_approved',
      'actions',
    ]);
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-opinions-channel');
    expect(opinionServiceMock.getOpinions).not.toHaveBeenCalled();

    await createComponent({
      type: 'medical',
      patient_request: {} as PatientRequest,
    });
    expect(opinionServiceMock.getOpinions).not.toHaveBeenCalled();

    await createComponent({
      patient_request: { id: 10 } as PatientRequest,
    });
    expect(opinionServiceMock.getOpinions).not.toHaveBeenCalled();
  });

  describe('Ciclo de vida e BroadcastChannel', () => {
    it('deve fechar o BroadcastChannel ao destruir e ignorar erro caso close lance exceção', () => {
      fixture.destroy();
      expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);

      broadcastChannelMock.close.mockImplementationOnce(() => {
        throw new Error('Falha ao fechar canal');
      });
      expect(() => component.ngOnDestroy()).not.toThrow();
    });

    it('deve recarregar pareceres sem loading ao receber mensagem "update" e ignorar outras mensagens', async () => {
      const firstList = [
        { id: 1, name: 'Parecer 1', professional: { name: 'Ana Silva' } },
      ] as unknown as PatientRequestOpinion[];
      const updatedList = [
        { id: 2, name: 'Parecer 2', professional: { name: 'Carlos Souza' } },
      ] as unknown as PatientRequestOpinion[];

      opinionServiceMock.getOpinions
        .mockReturnValueOnce(of(firstList))
        .mockReturnValueOnce(of(updatedList));

      await createComponent({
        type: 'medical',
        patient_request: { id: 15 } as PatientRequest,
      });

      expect(opinionServiceMock.getOpinions).toHaveBeenCalledTimes(1);
      expect(component['dataSource'].data[0]?.id).toBe(1);

      broadcastChannelMock.onmessage?.({ data: 'outro-evento' } as MessageEvent<string>);
      expect(opinionServiceMock.getOpinions).toHaveBeenCalledTimes(1);

      broadcastChannelMock.onmessage?.({ data: 'update' } as MessageEvent<string>);
      fixture.detectChanges();

      expect(opinionServiceMock.getOpinions).toHaveBeenCalledTimes(2);
      expect(opinionServiceMock.getOpinions).toHaveBeenLastCalledWith('medical', 15);
      expect(component['dataSource'].data[0]?.id).toBe(2);
      expect(component['isLoading']()).toBe(false);
    });
  });

  describe('checkPermissions', () => {
    it('deve retornar true quando permissão não existir e false quando existir em alguma role', async () => {
      expect(component['checkPermissions']('opinions.create')).toBe(true);

      await createComponent({
        roles: [
          { permissions: [{ name: 'opinions.view' }] },
          { permissions: [{ name: 'opinions.create' }] },
        ] as unknown as Role[],
      });

      expect(component['checkPermissions']('opinions.create')).toBe(false);
      expect(component['checkPermissions']('opinions.delete')).toBe(true);
    });
  });

  describe('Carregamento e formatação de pareceres', () => {
    it('deve mapear linhas formatando nome longo/curto/vazio e nome do responsável', async () => {
      const longTitle = 'A'.repeat(40);
      const expectedTruncated = `${'A'.repeat(18)} ...${'A'.repeat(5)}`;

      const opinions = [
        {
          id: 1,
          name: `  ${longTitle}  `,
          is_approved: true,
          professional: { name: '  Maria da Silva Santos  ' },
        },
        {
          id: 2,
          name: 'Parecer Curto',
          is_approved: false,
          professional: { name: 'João' },
        },
        {
          id: 3,
          name: '',
          is_approved: false,
          professional: { name: '   ' },
        },
        {
          id: 4,
          name: 'Sem Profissional',
          is_approved: true,
        },
      ] as unknown as PatientRequestOpinion[];

      opinionServiceMock.getOpinions.mockReturnValue(of(opinions));

      await createComponent({
        type: 'social',
        patient_request: { id: 30 } as PatientRequest,
      });

      expect(opinionServiceMock.getOpinions).toHaveBeenCalledWith('social', 30);
      expect(component['areaType']()).toBe('social');
      expect(component['isLoading']()).toBe(false);
      expect(component['dataSource'].data).toHaveLength(4);

      expect(component['dataSource'].data[0]?.name).toBe(expectedTruncated);
      expect(component['dataSource'].data[0]?.responsibleName).toBe('Maria Santos');
      expect(component['dataSource'].data[0]?.rawOpinion).toEqual(opinions[0]);

      expect(component['dataSource'].data[1]?.name).toBe('Parecer Curto');
      expect(component['dataSource'].data[1]?.responsibleName).toBe('João');

      expect(component['dataSource'].data[2]?.name).toBe('');
      expect(component['dataSource'].data[2]?.responsibleName).toBe('Não informado');

      expect(component['dataSource'].data[3]?.responsibleName).toBe('Não informado');
    });

    it('deve lidar com resposta nula ao buscar pareceres', async () => {
      opinionServiceMock.getOpinions.mockReturnValue(
        of(null as unknown as PatientRequestOpinion[])
      );

      await createComponent({
        type: 'medical',
        patient_request: { id: 31 } as PatientRequest,
      });

      expect(component['dataSource'].data).toEqual([]);
      expect(component['isLoading']()).toBe(false);
    });

    it('deve limpar dataSource e exibir mensagem de erro do backend ou padrão ao falhar', async () => {
      component['dataSource'].data = [
        { id: 99, name: 'Antigo', responsibleName: 'Teste', rawOpinion: {} as PatientRequestOpinion },
      ] as unknown as typeof component['dataSource']['data'];

      opinionServiceMock.getOpinions.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Erro específico da API.' } }))
      );

      await createComponent({
        type: 'medical',
        patient_request: { id: 32 } as PatientRequest,
      });

      expect(component['dataSource'].data).toEqual([]);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Erro específico da API.');
      expect(component['isLoading']()).toBe(false);

      opinionServiceMock.getOpinions.mockReturnValueOnce(
        throwError(() => new Error('Falha de rede'))
      );

      await createComponent({
        type: 'medical',
        patient_request: { id: 32 } as PatientRequest,
      });

      expect(component['dataSource'].data).toEqual([]);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Não foi possível carregar os pareceres da solicitação.'
      );
      expect(component['isLoading']()).toBe(false);
    });
  });

  describe('Ações de Dialog e sincronização após fechamento', () => {
    it('deve abrir PatientRequestOpinionCreateComponent e atualizar/postar no canal quando afterClosed retornar true', async () => {
      const afterClosed$ = new Subject<unknown>();
      dialogMock.open.mockReturnValue({ afterClosed: () => afterClosed$.asObservable() });
      opinionServiceMock.getOpinions.mockReturnValue(of([]));

      const request = { id: 50 } as PatientRequest;
      await createComponent({ type: 'medical', patient_request: request });

      component['opinionCreate']();

      expect(dialogMock.open).toHaveBeenCalledWith(
        PatientRequestOpinionCreateComponent,
        {
          width: '1200px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: noopStrategyMock,
          data: { patient_request: request, type: 'medical' },
        }
      );

      const callsBefore = opinionServiceMock.getOpinions.mock.calls.length;
      afterClosed$.next(false);
      expect(opinionServiceMock.getOpinions).toHaveBeenCalledTimes(callsBefore);
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();

      afterClosed$.next(true);
      expect(opinionServiceMock.getOpinions).toHaveBeenCalledTimes(callsBefore + 1);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('deve abrir PatientRequestOpinionDetailComponent sem disparar refresh mesmo se afterClosed retornar true', async () => {
      const afterClosed$ = new Subject<unknown>();
      dialogMock.open.mockReturnValue({ afterClosed: () => afterClosed$.asObservable() });

      await createComponent({ type: 'medical', patient_request: { id: 50 } as PatientRequest });
      const callsBefore = opinionServiceMock.getOpinions.mock.calls.length;

      const rawOpinion = { id: 10, name: 'Detalhe' } as PatientRequestOpinion;
      const row = { ...rawOpinion, responsibleName: 'Fulano', rawOpinion };

      component['opinionDetail'](row);

      expect(dialogMock.open).toHaveBeenCalledWith(
        PatientRequestOpinionDetailComponent,
        {
          width: '1200px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: noopStrategyMock,
          data: { opinion: rawOpinion, type: 'medical' },
        }
      );

      afterClosed$.next(true);
      expect(opinionServiceMock.getOpinions).toHaveBeenCalledTimes(callsBefore);
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir PatientRequestOpinionUpdateComponent e sincronizar quando afterClosed retornar true', async () => {
      const afterClosed$ = new Subject<unknown>();
      dialogMock.open.mockReturnValue({ afterClosed: () => afterClosed$.asObservable() });

      await createComponent({ type: 'social', patient_request: { id: 51 } as PatientRequest });
      const callsBefore = opinionServiceMock.getOpinions.mock.calls.length;

      const rawOpinion = { id: 11, name: 'Editar' } as PatientRequestOpinion;
      const row = { ...rawOpinion, responsibleName: 'Beltrano', rawOpinion };

      component['opinionUpdate'](row);

      expect(dialogMock.open).toHaveBeenCalledWith(
        PatientRequestOpinionUpdateComponent,
        {
          width: '1200px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: noopStrategyMock,
          data: { opinion: rawOpinion, type: 'social' },
        }
      );

      afterClosed$.next(true);
      expect(opinionServiceMock.getOpinions).toHaveBeenCalledTimes(callsBefore + 1);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('deve abrir PatientRequestOpinionDeleteComponent com largura pequena e sincronizar quando afterClosed retornar true', async () => {
      const afterClosed$ = new Subject<unknown>();
      dialogMock.open.mockReturnValue({ afterClosed: () => afterClosed$.asObservable() });

      await createComponent({ type: 'medical', patient_request: { id: 52 } as PatientRequest });
      const callsBefore = opinionServiceMock.getOpinions.mock.calls.length;

      const rawOpinion = { id: 12, name: 'Excluir' } as PatientRequestOpinion;
      const row = { ...rawOpinion, responsibleName: 'Ciclano', rawOpinion };

      component['opinionDelete'](row);

      expect(dialogMock.open).toHaveBeenCalledWith(
        PatientRequestOpinionDeleteComponent,
        {
          width: '400px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: noopStrategyMock,
          data: { opinion: rawOpinion, type: 'medical' },
        }
      );

      afterClosed$.next(true);
      expect(opinionServiceMock.getOpinions).toHaveBeenCalledTimes(callsBefore + 1);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });
  });
});