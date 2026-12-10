// src/app/tfd/components/patient-request-opinions/patient-request-opinion-update/patient-request-opinion-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestOpinion } from '../../../models/patient-request-opinion.model';
import {
  OpinionAreaType,
  PatientRequestOpinionService,
} from '../../../services/patient-request-opinion.service';
import { PatientRequestOpinionUpdateComponent } from './patient-request-opinion-update.component';

type PatientRequestOpinionUpdateDialogData = {
  opinion?: PatientRequestOpinion;
  type?: OpinionAreaType;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestOpinionUpdateComponent', () => {
  let component: PatientRequestOpinionUpdateComponent;
  let fixture: ComponentFixture<PatientRequestOpinionUpdateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let opinionServiceMock: {
    updateOpinion: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  async function createComponent(
    dialogData: PatientRequestOpinionUpdateDialogData | null = null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestOpinionUpdateComponent],
        providers: [
          { provide: PatientRequestOpinionService, useValue: opinionServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestOpinionUpdateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestOpinionUpdateComponent);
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
      updateOpinion: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent({
      type: 'medical',
      opinion: {
        id: 42,
        name: 'Parecer Inicial',
        content: '<p>Texto original</p>',
        is_approved: true,
      } as unknown as PatientRequestOpinion,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir o BroadcastChannel e inicializar formulário com dados de opinion', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['opinionForm'].getRawValue()).toEqual({
      name: 'Parecer Inicial',
      content: '<p>Texto original</p>',
      is_approved: true,
    });
    expect(component['opinionForm'].valid).toBe(true);
    expect(component['editor']).toBeDefined();
    expect(component['toolbar'].length).toBeGreaterThan(0);
    expect(component['errorMessages']['name']?.[0]?.type).toBe('required');
    expect(component['errorMessages']['content']?.[0]?.type).toBe('required');
    expect(component['errorMessages']['is_approved']?.[0]?.type).toBe('required');
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-opinions-channel');
  });

  it('deve inicializar formulário com valores padrão quando opinion não for informado', async () => {
    await createComponent(null);

    expect(component['opinionForm'].getRawValue()).toEqual({
      name: '',
      content: '',
      is_approved: false,
    });
    expect(component['opinionForm'].invalid).toBe(true);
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
    it('deve exibir mensagem de erro e não chamar serviço quando opinion.id ou type estiverem ausentes', async () => {
      await createComponent({
        type: 'medical',
        opinion: {} as PatientRequestOpinion,
      });
      component['onSubmit']();

      await createComponent({
        opinion: { id: 42 } as PatientRequestOpinion,
      });
      component['onSubmit']();

      await createComponent(null);
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(3);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador do parecer ou perfil inválido.'
      );
      expect(opinionServiceMock.updateOpinion).not.toHaveBeenCalled();
    });

    it('deve marcar campos como touched e não enviar quando formulário for inválido', () => {
      const markAllAsTouchedSpy = vi.spyOn(component['opinionForm'], 'markAllAsTouched');
      component['opinionForm'].patchValue({ name: '', content: '' });

      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(opinionServiceMock.updateOpinion).not.toHaveBeenCalled();
    });

    it('deve atualizar parecer com mensagem da API, notificar BroadcastChannel e fechar dialog', () => {
      opinionServiceMock.updateOpinion.mockReturnValue(
        of({ message: 'Parecer atualizado pela API!' })
      );

      component['opinionForm'].setValue({
        name: 'Parecer Revisado',
        content: '<p>Conteúdo atualizado</p>',
        is_approved: false,
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(opinionServiceMock.updateOpinion).toHaveBeenCalledWith('medical', 42, {
        name: 'Parecer Revisado',
        content: '<p>Conteúdo atualizado</p>',
        is_approved: false,
      });
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Parecer atualizado pela API!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', async () => {
      await createComponent({
        type: 'social',
        opinion: {
          id: 43,
          name: 'Parecer Social',
          content: '<p>Conteúdo</p>',
          is_approved: true,
        } as unknown as PatientRequestOpinion,
      });
      opinionServiceMock.updateOpinion.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(opinionServiceMock.updateOpinion).toHaveBeenCalledWith('social', 43, {
        name: 'Parecer Social',
        content: '<p>Conteúdo</p>',
        is_approved: true,
      });
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Parecer atualizado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de erro do backend ou padrão em caso de falha e reverter isSubmitting', () => {
      opinionServiceMock.updateOpinion
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Falha de validação no servidor.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Falha de validação no servidor.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao processar a atualização do parecer.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});