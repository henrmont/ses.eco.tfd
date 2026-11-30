import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestOpinionUpdateComponent,
  PatientRequestOpinionUpdateDialogData,
} from './patient-request-opinion-update.component';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestOpinion } from '../../../models/patient-request-opinion.model';
import { PatientRequestOpinionService } from '../../../services/patient-request-opinion.service';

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

  const defaultDialogData: PatientRequestOpinionUpdateDialogData = {
    type: 'medical',
    opinion: {
      id: 45,
      name: 'Parecer Inicial',
      content: '<p>Conteúdo inicial</p>',
      is_approved: true,
    } as unknown as PatientRequestOpinion,
  };

  async function createComponent(
    dialogData: PatientRequestOpinionUpdateDialogData | null = defaultDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestOpinionUpdateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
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

    await createComponent();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir o BroadcastChannel e preencher opinionForm com dados do parecer', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-opinions-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['opinionForm'].enabled).toBe(true);
    expect(component['opinionForm'].getRawValue()).toEqual({
      name: 'Parecer Inicial',
      content: '<p>Conteúdo inicial</p>',
      is_approved: true,
    });
    expect(component['errorMessages']['name']?.[0]?.type).toBe('required');
    expect(component['errorMessages']['content']?.[0]?.type).toBe('required');
    expect(component['errorMessages']['is_approved']?.[0]?.type).toBe('required');
    expect(component['toolbar'].length).toBeGreaterThan(0);
  });

  it('deve inicializar opinionForm com valores padrão quando opinion ou data estiverem ausentes', async () => {
    await createComponent(null);

    expect(component['opinionForm'].getRawValue()).toEqual({
      name: '',
      content: '',
      is_approved: false,
    });
  });

  it('deve destruir o editor e fechar o BroadcastChannel ao destruir o componente', () => {
    const destroySpy = vi.spyOn(component['editor'], 'destroy');

    fixture.destroy();

    expect(destroySpy).toHaveBeenCalledTimes(1);
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Atualização de Parecer (onSubmit)', () => {
    it('deve exibir mensagem e não chamar updateOpinion quando opinion.id ou type forem inválidos', async () => {
      await createComponent(null);

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador do parecer ou perfil inválido.'
      );
      expect(opinionServiceMock.updateOpinion).not.toHaveBeenCalled();

      await createComponent({
        opinion: { id: 45 } as unknown as PatientRequestOpinion,
      });

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador do parecer ou perfil inválido.'
      );
      expect(opinionServiceMock.updateOpinion).not.toHaveBeenCalled();
    });

    it('deve marcar campos como tocados e não chamar updateOpinion quando opinionForm for inválido', async () => {
      await createComponent({
        type: 'medical',
        opinion: { id: 45, name: '', content: '', is_approved: false } as unknown as PatientRequestOpinion,
      });

      const markAllAsTouchedSpy = vi.spyOn(component['opinionForm'], 'markAllAsTouched');

      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(opinionServiceMock.updateOpinion).not.toHaveBeenCalled();
    });

    it('deve desabilitar form durante submissão, enviar payload, notificar canal e fechar dialog no sucesso', () => {
      const pending$ = new Subject<{ message?: string }>();
      opinionServiceMock.updateOpinion.mockReturnValue(pending$.asObservable());

      component['opinionForm'].setValue({
        name: 'Parecer Atualizado',
        content: '<p>Conteúdo revisado</p>',
        is_approved: false,
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['opinionForm'].disabled).toBe(true);
      expect(opinionServiceMock.updateOpinion).toHaveBeenCalledWith('medical', 45, {
        name: 'Parecer Atualizado',
        content: '<p>Conteúdo revisado</p>',
        is_approved: false,
      });

      pending$.next({ message: 'Parecer alterado!' });
      pending$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['opinionForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Parecer alterado!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      opinionServiceMock.updateOpinion.mockReturnValue(of({}));

      component['opinionForm'].setValue({
        name: 'Parecer Social Atualizado',
        content: '<p>Atualizado</p>',
        is_approved: true,
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Parecer atualizado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      opinionServiceMock.updateOpinion.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Parecer bloqueado para edição.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Parecer bloqueado para edição.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
      expect(component['opinionForm'].enabled).toBe(true);

      opinionServiceMock.updateOpinion.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao processar a atualização do parecer.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
      expect(component['opinionForm'].enabled).toBe(true);
    });
  });
});