// src/app/tfd/components/patient-request-opinions/patient-request-undo/patient-request-undo.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { Professionals } from '../../../enums/professionals';
import { PatientRequest } from '../../../models/patient-request.model';
import {
  OpinionAreaType,
  PatientRequestOpinionService,
} from '../../../services/patient-request-opinion.service';
import { PatientRequestUndoComponent } from './patient-request-undo.component';

type PatientRequestUndoDialogData = {
  patient_request?: PatientRequest;
  type?: OpinionAreaType;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestUndoComponent', () => {
  let component: PatientRequestUndoComponent;
  let fixture: ComponentFixture<PatientRequestUndoComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let opinionServiceMock: {
    undoPatientRequest: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  async function createComponent(
    dialogData: PatientRequestUndoDialogData | null = null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestUndoComponent],
        providers: [
          { provide: PatientRequestOpinionService, useValue: opinionServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestUndoComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestUndoComponent);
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
      undoPatientRequest: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir BroadcastChannel e inicializar formulário vazio', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['undoForm'].getRawValue()).toEqual({
      to: '',
      reason: '',
    });
    expect(component['undoForm'].invalid).toBe(true);
    expect(component['destinationOptions']()).toEqual([]);
    expect(component['errorMessages']['reason']?.[0]?.type).toBe('required');
    expect(component['errorMessages']['to']?.[0]?.type).toBe('required');
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-opinions-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  it('deve desabilitar e reabilitar undoForm conforme o signal isSubmitting muda', () => {
    expect(component['undoForm'].enabled).toBe(true);

    component['isSubmitting'].set(true);
    fixture.detectChanges();
    expect(component['undoForm'].disabled).toBe(true);

    component['isSubmitting'].set(false);
    fixture.detectChanges();
    expect(component['undoForm'].enabled).toBe(true);
  });

  describe('destinationOptions', () => {
    it('deve incluir opção social e omitir travel/cost_assistance quando type for "medical" e request.type for "Entrada"', async () => {
      await createComponent({
        type: 'medical',
        patient_request: {
          id: 10,
          type: 'Entrada',
          report: {
            patient_care: {
              user: { professional: { name: '  Ana Cadastro  ' } },
            },
          },
          owner_professional: { name: '  Bruno Admin  ' },
          social_professional: { name: '  Carla Social  ' },
          medical_professional: { name: 'Dr. Daniel' },
          travel_professional: { name: 'Eva Passagem' },
          cost_assistance_professional: { name: 'Fábio Ajuda' },
        } as unknown as PatientRequest,
      });

      expect(component['destinationOptions']()).toEqual([
        {
          value: 'user',
          label: `${Professionals.CADASTRO} (Ana Cadastro)`,
        },
        {
          value: 'owner',
          label: `${Professionals.ADMINISTRATIVO} (Bruno Admin)`,
        },
        {
          value: 'social',
          label: `${Professionals.ASSISTENTE_SOCIAL} (Carla Social)`,
        },
      ]);
    });

    it('deve incluir opção medical e travel/cost_assistance quando type não for "medical" e request.type não for "Entrada"', async () => {
      await createComponent({
        type: 'social',
        patient_request: {
          id: 20,
          type: 'Retorno',
          report: {
            patient_care: {
              user: { professional: { name: 'Gabriel Cadastro' } },
            },
          },
          owner_professional: { name: 'Helena Admin' },
          social_professional: { name: 'Igor Social' },
          medical_professional: { name: '  Dra. Júlia  ' },
          travel_professional: { name: '  Lucas Passagem  ' },
          cost_assistance_professional: { name: '  Mariana Ajuda  ' },
        } as unknown as PatientRequest,
      });

      expect(component['destinationOptions']()).toEqual([
        {
          value: 'user',
          label: `${Professionals.CADASTRO} (Gabriel Cadastro)`,
        },
        {
          value: 'owner',
          label: `${Professionals.ADMINISTRATIVO} (Helena Admin)`,
        },
        {
          value: 'medical',
          label: `${Professionals.MEDICO} (Dra. Júlia)`,
        },
        {
          value: 'travel',
          label: `${Professionals.PASSAGEM} (Lucas Passagem)`,
        },
        {
          value: 'cost_assistance',
          label: `${Professionals.AJUDA_DE_CUSTO} (Mariana Ajuda)`,
        },
      ]);
    });

    it('deve usar "Não informado" quando nomes dos profissionais estiverem ausentes ou vazios', async () => {
      await createComponent({
        type: 'social',
        patient_request: {
          id: 30,
          type: 'Retorno',
          report: { patient_care: { user: { professional: { name: '   ' } } } },
          owner_professional: null,
        } as unknown as PatientRequest,
      });

      expect(component['destinationOptions']()).toEqual([
        {
          value: 'user',
          label: `${Professionals.CADASTRO} (Não informado)`,
        },
        {
          value: 'owner',
          label: `${Professionals.ADMINISTRATIVO} (Não informado)`,
        },
        {
          value: 'medical',
          label: `${Professionals.MEDICO} (Não informado)`,
        },
        {
          value: 'travel',
          label: `${Professionals.PASSAGEM} (Não informado)`,
        },
        {
          value: 'cost_assistance',
          label: `${Professionals.AJUDA_DE_CUSTO} (Não informado)`,
        },
      ]);
    });
  });

  describe('onSubmit', () => {
    it('deve marcar campos como touched e não chamar serviço quando formulário for inválido', async () => {
      await createComponent({
        type: 'medical',
        patient_request: { id: 10 } as PatientRequest,
      });

      const markAllAsTouchedSpy = vi.spyOn(component['undoForm'], 'markAllAsTouched');
      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(opinionServiceMock.undoPatientRequest).not.toHaveBeenCalled();
    });

    it('deve exibir mensagem de erro e não chamar serviço quando patient_request.id ou type estiverem ausentes', async () => {
      await createComponent({
        type: 'medical',
        patient_request: {} as PatientRequest,
      });
      component['undoForm'].setValue({ to: 'owner', reason: 'Falta documento' });
      component['onSubmit']();

      await createComponent({
        patient_request: { id: 10 } as PatientRequest,
      });
      component['undoForm'].setValue({ to: 'owner', reason: 'Falta documento' });
      component['onSubmit']();

      await createComponent(null);
      component['undoForm'].setValue({ to: 'owner', reason: 'Falta documento' });
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(3);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação ou perfil inválido.'
      );
      expect(opinionServiceMock.undoPatientRequest).not.toHaveBeenCalled();
    });

    it('deve devolver solicitação com mensagem da API, postar no BroadcastChannel e fechar dialog', async () => {
      await createComponent({
        type: 'medical',
        patient_request: { id: 77 } as PatientRequest,
      });
      opinionServiceMock.undoPatientRequest.mockReturnValue(
        of({ message: 'Devolução registrada pela API.' })
      );

      component['undoForm'].setValue({
        to: 'social',
        reason: 'Necessita avaliação social prévia.',
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(opinionServiceMock.undoPatientRequest).toHaveBeenCalledWith('medical', 77, {
        to: 'social',
        reason: 'Necessita avaliação social prévia.',
      });
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Devolução registrada pela API.'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', async () => {
      await createComponent({
        type: 'social',
        patient_request: { id: 78 } as PatientRequest,
      });
      opinionServiceMock.undoPatientRequest.mockReturnValue(of({}));

      component['undoForm'].setValue({
        to: 'user',
        reason: 'Dados incompletos.',
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação devolvida com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de erro do backend ou padrão em caso de falha e reverter isSubmitting', async () => {
      await createComponent({
        type: 'medical',
        patient_request: { id: 79 } as PatientRequest,
      });

      opinionServiceMock.undoPatientRequest
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Não é possível devolver neste status.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['undoForm'].setValue({ to: 'owner', reason: 'Motivo 1' });
      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Não é possível devolver neste status.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      component['undoForm'].setValue({ to: 'owner', reason: 'Motivo 2' });
      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar devolver a solicitação.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});