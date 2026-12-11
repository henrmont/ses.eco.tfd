// src/app/tfd/components/patient-request-travels/patient-request-undo/patient-request-undo.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { Professionals } from '../../../enums/professionals';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';
import { PatientRequestUndoComponent } from './patient-request-undo.component';

type PatientRequestUndoDialogData = {
  patient_request?: PatientRequest;
};

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestUndoComponent', () => {
  let component: PatientRequestUndoComponent;
  let fixture: ComponentFixture<PatientRequestUndoComponent>;

  let channelInstance: MockBroadcastChannel;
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
      id: 88,
      report: {
        patient_care: {
          user: {
            professional: { name: '  Ana Cadastro  ' },
          },
        },
      },
      owner_professional: { name: 'Carlos Admin' },
      social_professional: { name: 'Beatriz Social' },
      medical_professional: { name: 'Dr. Marcos' },
      cost_assistance_professional: { name: 'Paula Ajuda' },
    } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestUndoDialogData | null = null
  ): Promise<void> {
    channelInstance = new MockBroadcastChannel();

    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return channelInstance;
      })
    );

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestUndoComponent],
        providers: [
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
    travelServiceMock = {
      undoPatientRequest: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent(baseDialogData);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir BroadcastChannel, inicializar undoForm e montar destinationOptions', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['undoForm'].value).toEqual({ to: '', reason: '' });
    expect(component['undoForm'].invalid).toBe(true);
    expect(component['destinationOptions']()).toEqual([
      { value: 'user', label: `${Professionals.CADASTRO} (Ana Cadastro)` },
      { value: 'owner', label: `${Professionals.ADMINISTRATIVO} (Carlos Admin)` },
      { value: 'social', label: `${Professionals.ASSISTENTE_SOCIAL} (Beatriz Social)` },
      { value: 'medical', label: `${Professionals.MEDICO} (Dr. Marcos)` },
      { value: 'cost_assistance', label: `${Professionals.AJUDA_DE_CUSTO} (Paula Ajuda)` },
    ]);
  });

  it('deve usar "Não informado" para profissionais ausentes ou em branco e retornar [] quando patient_request faltar', async () => {
    await createComponent({
      patient_request: {
        id: 89,
        report: { patient_care: { user: { professional: { name: '   ' } } } },
        owner_professional: null,
        social_professional: undefined,
        medical_professional: { name: '' },
      } as unknown as PatientRequest,
    });

    expect(component['destinationOptions']()).toEqual([
      { value: 'user', label: `${Professionals.CADASTRO} (Não informado)` },
      { value: 'owner', label: `${Professionals.ADMINISTRATIVO} (Não informado)` },
      { value: 'social', label: `${Professionals.ASSISTENTE_SOCIAL} (Não informado)` },
      { value: 'medical', label: `${Professionals.MEDICO} (Não informado)` },
      { value: 'cost_assistance', label: `${Professionals.AJUDA_DE_CUSTO} (Não informado)` },
    ]);

    await createComponent({});
    expect(component['destinationOptions']()).toEqual([]);

    await createComponent(null);
    expect(component['destinationOptions']()).toEqual([]);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('onSubmit()', () => {
    it('não deve submeter e deve marcar controles como touched quando o formulário for inválido', () => {
      const markAllAsTouchedSpy = vi.spyOn(component['undoForm'], 'markAllAsTouched');

      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(travelServiceMock.undoPatientRequest).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve exibir mensagem de dado inválido quando patient_request.id estiver ausente', async () => {
      await createComponent({ patient_request: {} as PatientRequest });
      component['undoForm'].setValue({
        to: 'medical',
        reason: 'Falta laudo complementar',
      });

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação ou perfil inválido.'
      );
      expect(travelServiceMock.undoPatientRequest).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve desabilitar form durante envio, exibir mensagem, notificar canal e fechar dialog no sucesso', () => {
      component['undoForm'].setValue({
        to: 'social',
        reason: 'Atualizar parecer social',
      });

      const response$ = new Subject<ApiResponse>();
      travelServiceMock.undoPatientRequest.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['undoForm'].disabled).toBe(true);
      expect(travelServiceMock.undoPatientRequest).toHaveBeenCalledWith(88, {
        to: 'social',
        reason: 'Atualizar parecer social',
      });

      response$.next({ message: 'Devolvida pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['undoForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Devolvida pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response.message não vier preenchida', () => {
      component['undoForm'].setValue({
        to: 'owner',
        reason: 'Ajuste administrativo',
      });
      travelServiceMock.undoPatientRequest.mockReturnValueOnce(of({} as ApiResponse));

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação devolvida com sucesso!'
      );
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e reabilitar formulário em caso de falha', () => {
      component['undoForm'].setValue({
        to: 'medical',
        reason: 'Revisão médica',
      });

      travelServiceMock.undoPatientRequest
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Solicitação já devolvida.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Solicitação já devolvida.');
      expect(component['isSubmitting']()).toBe(false);
      expect(component['undoForm'].enabled).toBe(true);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar devolver a solicitação.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});