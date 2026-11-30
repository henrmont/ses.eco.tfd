import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestOpinionCreateComponent,
  PatientRequestOpinionCreateDialogData,
} from './patient-request-opinion-create.component';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestOpinionService } from '../../../services/patient-request-opinion.service';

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

  const defaultDialogData: PatientRequestOpinionCreateDialogData = {
    type: 'medical',
    patient_request: {
      id: 91,
    } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestOpinionCreateDialogData | null = defaultDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestOpinionCreateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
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

    await createComponent();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir o BroadcastChannel e inicializar opinionForm e errorMessages', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-opinions-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['opinionForm'].enabled).toBe(true);
    expect(component['opinionForm'].getRawValue()).toEqual({
      name: '',
      content: '',
      is_approved: false,
    });
    expect(component['errorMessages']['name']?.[0]?.type).toBe('required');
    expect(component['errorMessages']['content']?.[0]?.type).toBe('required');
    expect(component['errorMessages']['is_approved']?.[0]?.type).toBe('required');
    expect(component['toolbar'].length).toBeGreaterThan(0);
  });

  it('deve destruir o editor e fechar o BroadcastChannel ao destruir o componente', () => {
    const destroySpy = vi.spyOn(component['editor'], 'destroy');

    fixture.destroy();

    expect(destroySpy).toHaveBeenCalledTimes(1);
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Criação de Parecer (onSubmit)', () => {
    it('deve exibir mensagem e não chamar createOpinion quando patient_request.id ou type forem inválidos', async () => {
      await createComponent(null);

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação ou perfil inválido.'
      );
      expect(opinionServiceMock.createOpinion).not.toHaveBeenCalled();

      await createComponent({
        patient_request: { id: 91 } as unknown as PatientRequest,
      });

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação ou perfil inválido.'
      );
      expect(opinionServiceMock.createOpinion).not.toHaveBeenCalled();
    });

    it('deve marcar campos como tocados e não chamar createOpinion quando opinionForm for inválido', () => {
      const markAllAsTouchedSpy = vi.spyOn(component['opinionForm'], 'markAllAsTouched');

      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(opinionServiceMock.createOpinion).not.toHaveBeenCalled();
    });

    it('deve desabilitar form durante submissão, enviar payload, notificar canal e fechar dialog no sucesso', () => {
      const pending$ = new Subject<{ message?: string }>();
      opinionServiceMock.createOpinion.mockReturnValue(pending$.asObservable());

      component['opinionForm'].setValue({
        name: 'Parecer favorável',
        content: '<p>Paciente apto ao tratamento fora do domicílio.</p>',
        is_approved: true,
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['opinionForm'].disabled).toBe(true);
      expect(opinionServiceMock.createOpinion).toHaveBeenCalledWith('medical', 91, {
        name: 'Parecer favorável',
        content: '<p>Paciente apto ao tratamento fora do domicílio.</p>',
        is_approved: true,
      });

      pending$.next({ message: 'Parecer registrado!' });
      pending$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['opinionForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Parecer registrado!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      opinionServiceMock.createOpinion.mockReturnValue(of({}));

      component['opinionForm'].setValue({
        name: 'Parecer social',
        content: '<p>Documentação conferida.</p>',
        is_approved: false,
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Parecer criado com sucesso!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      opinionServiceMock.createOpinion.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Parecer duplicado.' } }))
      );

      component['opinionForm'].setValue({
        name: 'Parecer duplicado',
        content: '<p>Conteúdo</p>',
        is_approved: true,
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Parecer duplicado.');
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
      expect(component['opinionForm'].enabled).toBe(true);

      opinionServiceMock.createOpinion.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao processar a criação do parecer.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
      expect(component['opinionForm'].enabled).toBe(true);
    });
  });
});