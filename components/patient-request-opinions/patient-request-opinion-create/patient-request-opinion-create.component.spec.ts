// src/app/tfd/components/patient-request-opinions/patient-request-opinion-create/patient-request-opinion-create.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import {
  OpinionAreaType,
  PatientRequestOpinionService,
} from '../../../services/patient-request-opinion.service';
import { PatientRequestOpinionCreateComponent } from './patient-request-opinion-create.component';

type PatientRequestOpinionCreateDialogData = {
  patient_request?: PatientRequest;
  type?: OpinionAreaType;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestOpinionCreateComponent', () => {
  let component: PatientRequestOpinionCreateComponent;
  let fixture: ComponentFixture<PatientRequestOpinionCreateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let opinionServiceMock: {
    createOpinion: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  async function createComponent(
    dialogData: PatientRequestOpinionCreateDialogData | null = null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestOpinionCreateComponent],
        providers: [
          { provide: PatientRequestOpinionService, useValue: opinionServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestOpinionCreateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestOpinionCreateComponent);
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
      createOpinion: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent({
      type: 'medical',
      patient_request: { id: 91 } as PatientRequest,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir o BroadcastChannel e inicializar formulário e estados', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['opinionForm'].getRawValue()).toEqual({
      name: '',
      content: '',
      is_approved: false,
    });
    expect(component['opinionForm'].invalid).toBe(true);
    expect(component['editor']).toBeDefined();
    expect(component['toolbar'].length).toBeGreaterThan(0);
    expect(component['errorMessages']['name']?.[0]?.type).toBe('required');
    expect(component['errorMessages']['content']?.[0]?.type).toBe('required');
    expect(component['errorMessages']['is_approved']?.[0]?.type).toBe('required');
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-opinions-channel');
  });

  it('deve destruir o editor e fechar o BroadcastChannel ao destruir o componente', () => {
    const editorDestroySpy = vi.spyOn(component['editor'], 'destroy');

    fixture.destroy();

    expect(editorDestroySpy).toHaveBeenCalledTimes(1);
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  it('deve desabilitar e reabilitar opinionForm conforme o signal isSubmitting muda', () => {
    expect(component['opinionForm'].enabled).toBe(true);

    component['isSubmitting'].set(true);
    fixture.detectChanges();
    expect(component['opinionForm'].disabled).toBe(true);

    component['isSubmitting'].set(false);
    fixture.detectChanges();
    expect(component['opinionForm'].enabled).toBe(true);
  });

  describe('onSubmit', () => {
    it('deve exibir mensagem de erro e não chamar serviço quando patient_request.id ou type estiverem ausentes', async () => {
      await createComponent({
        type: 'medical',
        patient_request: {} as PatientRequest,
      });
      component['onSubmit']();

      await createComponent({
        patient_request: { id: 91 } as PatientRequest,
      });
      component['onSubmit']();

      await createComponent(null);
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(3);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação ou perfil inválido.'
      );
      expect(opinionServiceMock.createOpinion).not.toHaveBeenCalled();
    });

    it('deve marcar campos como touched e não enviar quando formulário for inválido', () => {
      const markAllAsTouchedSpy = vi.spyOn(component['opinionForm'], 'markAllAsTouched');

      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(opinionServiceMock.createOpinion).not.toHaveBeenCalled();
    });

    it('deve criar parecer com mensagem da API, notificar BroadcastChannel e fechar dialog', () => {
      opinionServiceMock.createOpinion.mockReturnValue(
        of({ message: 'Parecer salvo!' })
      );

      component['opinionForm'].setValue({
        name: 'Parecer Médico Inicial',
        content: '<p>Conteúdo clínico</p>',
        is_approved: true,
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(opinionServiceMock.createOpinion).toHaveBeenCalledWith('medical', 91, {
        name: 'Parecer Médico Inicial',
        content: '<p>Conteúdo clínico</p>',
        is_approved: true,
      });
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Parecer salvo!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', async () => {
      await createComponent({
        type: 'social',
        patient_request: { id: 92 } as PatientRequest,
      });
      opinionServiceMock.createOpinion.mockReturnValue(of({}));

      component['opinionForm'].setValue({
        name: 'Parecer Social',
        content: '<p>Avaliação social</p>',
        is_approved: false,
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(opinionServiceMock.createOpinion).toHaveBeenCalledWith('social', 92, {
        name: 'Parecer Social',
        content: '<p>Avaliação social</p>',
        is_approved: false,
      });
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Parecer criado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de erro do backend ou padrão em caso de falha e reverter isSubmitting', () => {
      opinionServiceMock.createOpinion
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Conflito ao criar parecer.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['opinionForm'].setValue({
        name: 'Parecer 1',
        content: '<p>Texto 1</p>',
        is_approved: true,
      });

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Conflito ao criar parecer.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao processar a criação do parecer.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});