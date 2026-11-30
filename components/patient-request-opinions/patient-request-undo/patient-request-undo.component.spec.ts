import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestUndoComponent,
  PatientRequestUndoDialogData,
} from './patient-request-undo.component';
import { MessageService } from '../../../../core/services/message.service';
import { Professionals } from '../../../enums/professionals';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestOpinionService } from '../../../services/patient-request-opinion.service';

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

  const defaultPatientRequest = {
    id: 77,
    type: 'Saída',
    report: {
      patient_care: {
        user: {
          professional: { name: 'Ana Cadastro' },
        },
      },
    },
    owner_professional: { name: 'Carlos Admin' },
    social_professional: { name: 'Helena Social' },
    medical_professional: { name: 'Dr. Marcos Médico' },
    travel_professional: { name: 'Paula Passagem' },
    cost_assistance_professional: { name: 'Lucas Ajuda' },
  } as unknown as PatientRequest;

  const defaultDialogData: PatientRequestUndoDialogData = {
    type: 'medical',
    patient_request: defaultPatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestUndoDialogData | null = defaultDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestUndoComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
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

  it('deve criar o componente, abrir o BroadcastChannel e inicializar undoForm e errorMessages', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-opinions-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['undoForm'].enabled).toBe(true);
    expect(component['undoForm'].getRawValue()).toEqual({
      to: '',
      reason: '',
    });
    expect(component['errorMessages']['reason']?.[0]?.type).toBe('required');
    expect(component['errorMessages']['to']?.[0]?.type).toBe('required');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Opções de Destino (destinationOptions)', () => {
    it('deve retornar array vazio quando patient_request ou data estiverem ausentes', async () => {
      await createComponent(null);
      expect(component['destinationOptions']()).toEqual([]);

      await createComponent({ type: 'medical' });
      expect(component['destinationOptions']()).toEqual([]);
    });

    it('deve montar opções para type "medical" e request.type diferente de "Entrada"', () => {
      expect(component['destinationOptions']()).toEqual([
        {
          value: 'user',
          label: `${Professionals.CADASTRO} (Ana Cadastro)`,
        },
        {
          value: 'owner',
          label: `${Professionals.ADMINISTRATIVO} (Carlos Admin)`,
        },
        {
          value: 'social',
          label: `${Professionals.ASSISTENTE_SOCIAL} (Helena Social)`,
        },
        {
          value: 'travel',
          label: `${Professionals.PASSAGEM} (Paula Passagem)`,
        },
        {
          value: 'cost_assistance',
          label: `${Professionals.AJUDA_DE_CUSTO} (Lucas Ajuda)`,
        },
      ]);
    });

    it('deve incluir opção médica para type distinto de "medical" e omitir travel/cost_assistance quando type for "Entrada"', async () => {
      await createComponent({
        type: 'social',
        patient_request: {
          id: 78,
          type: 'Entrada',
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
      ]);
    });
  });

  describe('Devolução da Solicitação (onSubmit)', () => {
    it('deve marcar campos como tocados e não chamar undoPatientRequest quando undoForm for inválido', () => {
      const markAllAsTouchedSpy = vi.spyOn(component['undoForm'], 'markAllAsTouched');

      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(opinionServiceMock.undoPatientRequest).not.toHaveBeenCalled();
    });

    it('deve exibir mensagem e não chamar undoPatientRequest quando patient_request.id ou type forem inválidos', async () => {
      await createComponent(null);
      component['undoForm'].setValue({
        to: 'owner',
        reason: 'Ajuste documental',
      });

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação ou perfil inválido.'
      );
      expect(opinionServiceMock.undoPatientRequest).not.toHaveBeenCalled();

      await createComponent({
        patient_request: defaultPatientRequest,
      });
      component['undoForm'].setValue({
        to: 'owner',
        reason: 'Ajuste documental',
      });

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação ou perfil inválido.'
      );
      expect(opinionServiceMock.undoPatientRequest).not.toHaveBeenCalled();
    });

    it('deve desabilitar form durante submissão, enviar payload, notificar canal e fechar dialog no sucesso', () => {
      const pending$ = new Subject<{ message?: string }>();
      opinionServiceMock.undoPatientRequest.mockReturnValue(pending$.asObservable());

      component['undoForm'].setValue({
        to: 'social',
        reason: 'Necessária complementação social.',
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['undoForm'].disabled).toBe(true);
      expect(opinionServiceMock.undoPatientRequest).toHaveBeenCalledWith('medical', 77, {
        to: 'social',
        reason: 'Necessária complementação social.',
      });

      pending$.next({ message: 'Devolução registrada!' });
      pending$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['undoForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Devolução registrada!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      opinionServiceMock.undoPatientRequest.mockReturnValue(of({}));

      component['undoForm'].setValue({
        to: 'owner',
        reason: 'Retorno administrativo.',
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação devolvida com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      component['undoForm'].setValue({
        to: 'owner',
        reason: 'Motivo teste',
      });

      opinionServiceMock.undoPatientRequest.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Devolução não permitida.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Devolução não permitida.');
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
      expect(component['undoForm'].enabled).toBe(true);

      opinionServiceMock.undoPatientRequest.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar devolver a solicitação.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
      expect(component['undoForm'].enabled).toBe(true);
    });
  });
});