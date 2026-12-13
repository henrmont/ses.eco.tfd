// src/app/tfd/components/patient-request-accountabilities/patient-request-accountability-create/patient-request-accountability-create.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';
import { PatientRequestAccountabilityCreateComponent } from './patient-request-accountability-create.component';

interface PatientRequestAccountabilityCreateDialogData {
  patient_request?: PatientRequest;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestAccountabilityCreateComponent', () => {
  let component: PatientRequestAccountabilityCreateComponent;
  let fixture: ComponentFixture<PatientRequestAccountabilityCreateComponent>;

  let channelInstance: MockBroadcastChannel;
  let accountabilityServiceMock: {
    createAccountability: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientRequestAccountabilityCreateDialogData = {
    patient_request: { id: 77 } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestAccountabilityCreateDialogData | null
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
        imports: [PatientRequestAccountabilityCreateComponent],
        providers: [
          { provide: PatientRequestAccountabilityService, useValue: accountabilityServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestAccountabilityCreateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestAccountabilityCreateComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** Preenche o formulário com um valor válido. */
  function fillValidForm(name = 'Prestação de Contas Janeiro'): void {
    component['createAccountabilityForm'].patchValue({ name });
  }

  beforeEach(async () => {
    accountabilityServiceMock = {
      createAccountability: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel e iniciar o formulário inválido no init', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-accountabilities-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['createAccountabilityForm']).toBeDefined();
    expect(component['createAccountabilityForm'].get('name')?.value).toBeNull();
    expect(component['createAccountabilityForm'].invalid).toBe(true);
    expect(component['createAccountabilityForm'].enabled).toBe(true);
    expect(component['errorMessages']['name']).toEqual([
      { type: 'required', message: 'O nome da prestação de contas é obrigatório.' },
    ]);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  it('deve validar o campo obrigatório name', () => {
    const form = component['createAccountabilityForm'];
    const nameCtrl = form.get('name')!;

    expect(nameCtrl.hasError('required')).toBe(true);

    form.patchValue({ name: '' });
    expect(nameCtrl.hasError('required')).toBe(true);
    expect(form.invalid).toBe(true);

    fillValidForm();
    expect(nameCtrl.hasError('required')).toBe(false);
    expect(form.valid).toBe(true);
  });

  it('não deve quebrar o effect quando o formulário ainda não existir', () => {
    component['createAccountabilityForm'] = undefined as unknown as FormGroup;
    component['isSubmitting'].set(true);

    expect(() => fixture.detectChanges()).not.toThrow();
    expect(component['createAccountabilityForm']).toBeUndefined();
  });

  describe('onSubmit()', () => {
    it('não deve submeter e deve marcar campos como touched quando formulário for inválido', () => {
      const markAllAsTouchedSpy = vi.spyOn(
        component['createAccountabilityForm'],
        'markAllAsTouched'
      );

      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(component['createAccountabilityForm'].get('name')?.touched).toBe(true);
      expect(accountabilityServiceMock.createAccountability).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it.each([
      ['patient_request sem id', { patient_request: {} as PatientRequest }],
      ['dados sem patient_request', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])(
      'não deve submeter e deve exibir mensagem de erro quando requestId estiver ausente (%s)',
      async (_label, dialogData) => {
        await createComponent(dialogData as PatientRequestAccountabilityCreateDialogData | null);
        fillValidForm();

        component['onSubmit']();

        expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Solicitação não encontrada.');
        expect(accountabilityServiceMock.createAccountability).not.toHaveBeenCalled();
        expect(component['isSubmitting']()).toBe(false);
        expect(dialogRefMock.close).not.toHaveBeenCalled();
      }
    );

    it('não deve iniciar nova submissão se já estiver submetendo', () => {
      fillValidForm();
      const response$ = new Subject<ApiResponse>();
      accountabilityServiceMock.createAccountability.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();
      expect(component['isSubmitting']()).toBe(true);

      component['onSubmit']();
      expect(accountabilityServiceMock.createAccountability).toHaveBeenCalledTimes(1);
    });

    it('deve desabilitar form durante envio, exibir mensagem da API, notificar canal e fechar dialog no sucesso', () => {
      fillValidForm('Prestação Fevereiro');
      const response$ = new Subject<ApiResponse>();
      accountabilityServiceMock.createAccountability.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['createAccountabilityForm'].disabled).toBe(true);
      expect(accountabilityServiceMock.createAccountability).toHaveBeenCalledWith(77, {
        name: 'Prestação Fevereiro',
      });

      response$.next({ message: 'Prestação criada pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['createAccountabilityForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Prestação criada pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it.each([
      ['response sem message', {}],
      ['response nula', null],
    ])(
      'deve usar mensagem padrão de sucesso quando %s',
      (_label, response) => {
        fillValidForm();
        accountabilityServiceMock.createAccountability.mockReturnValueOnce(of(response));

        component['onSubmit']();
        fixture.detectChanges();

        expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
          'Prestação de contas criada com sucesso!'
        );
        expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
        expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      }
    );

    it('deve exibir mensagem de erro do backend ou fallback e reabilitar formulário em caso de falha', () => {
      fillValidForm();
      accountabilityServiceMock.createAccountability
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Já existe uma prestação com esse nome.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')))
        .mockReturnValueOnce(throwError(() => null));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Já existe uma prestação com esse nome.'
      );
      expect(component['isSubmitting']()).toBe(false);
      expect(component['createAccountabilityForm'].enabled).toBe(true);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro ao criar a prestação de contas.'
      );
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro ao criar a prestação de contas.'
      );
      expect(accountabilityServiceMock.createAccountability).toHaveBeenCalledTimes(3);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });
  });
});