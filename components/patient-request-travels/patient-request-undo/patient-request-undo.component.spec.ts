// src/app/tfd/components/patient-request-travels/patient-request-undo/patient-request-undo.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestUndoComponent,
  PatientRequestUndoDialogData,
} from './patient-request-undo.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { Professionals } from '../../../enums/professionals';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestUndoComponent', () => {
  let component: PatientRequestUndoComponent;
  let fixture: ComponentFixture<PatientRequestUndoComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let travelServiceMock: {
    undoPatientRequest: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientRequestUndoDialogData = {
    patient_request: {
      id: 33,
      report: {
        patient_care: {
          user: {
            professional: { name: 'Ana Cadastro' },
          },
        },
      },
      owner_professional: { name: 'Carlos Admin' },
      social_professional: { name: 'Beatriz Social' },
      medical_professional: { name: 'Dr. Lucas Médico' },
      cost_assistance_professional: { name: 'Fernanda Custo' },
    } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestUndoDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestUndoComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestTravelService, useValue: travelServiceMock },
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

    travelServiceMock = {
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

  it('deve criar o componente, abrir o BroadcastChannel e montar destinationOptions com os profissionais', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['undoForm'].enabled).toBe(true);

    expect(component['destinationOptions']()).toEqual([
      { value: 'user', label: `${Professionals.CADASTRO} (Ana Cadastro)` },
      { value: 'owner', label: `${Professionals.ADMINISTRATIVO} (Carlos Admin)` },
      { value: 'social', label: `${Professionals.ASSISTENTE_SOCIAL} (Beatriz Social)` },
      { value: 'medical', label: `${Professionals.MEDICO} (Dr. Lucas Médico)` },
      {
        value: 'cost_assistance',
        label: `${Professionals.AJUDA_DE_CUSTO} (Fernanda Custo)`,
      },
    ]);
  });

  it('deve usar "Não informado" para profissionais ausentes e retornar [] quando patient_request não existir', async () => {
    await createComponent({
      patient_request: { id: 33 } as unknown as PatientRequest,
    });

    expect(component['destinationOptions']()).toEqual([
      { value: 'user', label: `${Professionals.CADASTRO} (Não informado)` },
      { value: 'owner', label: `${Professionals.ADMINISTRATIVO} (Não informado)` },
      { value: 'social', label: `${Professionals.ASSISTENTE_SOCIAL} (Não informado)` },
      { value: 'medical', label: `${Professionals.MEDICO} (Não informado)` },
      { value: 'cost_assistance', label: `${Professionals.AJUDA_DE_CUSTO} (Não informado)` },
    ]);

    await createComponent(null);
    expect(component['destinationOptions']()).toEqual([]);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Devolução da Solicitação (onSubmit)', () => {
    it('não deve chamar undoPatientRequest quando undoForm for inválido', () => {
      component['onSubmit']();

      expect(travelServiceMock.undoPatientRequest).not.toHaveBeenCalled();
      expect(component['undoForm'].get('to')?.touched).toBe(true);
      expect(component['undoForm'].get('reason')?.touched).toBe(true);
    });

    it('deve exibir mensagem e não chamar undoPatientRequest quando requestId estiver ausente', async () => {
      await createComponent(null);
      component['undoForm'].setValue({
        to: 'medical',
        reason: 'Necessário complementar laudo',
      });

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação ou perfil inválido.'
      );
      expect(travelServiceMock.undoPatientRequest).not.toHaveBeenCalled();
    });

    it('deve desabilitar formulário durante envio, exibir mensagem, notificar canal e fechar dialog no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      travelServiceMock.undoPatientRequest.mockReturnValue(pending$.asObservable());

      component['undoForm'].setValue({
        to: 'social',
        reason: 'Ajustar parecer social',
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['undoForm'].disabled).toBe(true);
      expect(travelServiceMock.undoPatientRequest).toHaveBeenCalledWith(33, {
        to: 'social',
        reason: 'Ajustar parecer social',
      });

      pending$.next({ message: 'Solicitação devolvida!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Solicitação devolvida!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
      expect(component['undoForm'].enabled).toBe(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      travelServiceMock.undoPatientRequest.mockReturnValue(of({} as ApiResponse));

      component['undoForm'].setValue({
        to: 'owner',
        reason: 'Revisão administrativa',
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
        to: 'medical',
        reason: 'Motivo de teste',
      });

      travelServiceMock.undoPatientRequest.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Destino inválido para devolução.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Destino inválido para devolução.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
      expect(component['undoForm'].enabled).toBe(true);

      travelServiceMock.undoPatientRequest.mockReturnValueOnce(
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