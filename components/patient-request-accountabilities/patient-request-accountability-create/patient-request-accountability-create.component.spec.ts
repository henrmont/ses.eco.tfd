// src/app/tfd/components/patient-request-accountabilities/patient-request-accountability-create/patient-request-accountability-create.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestAccountabilityCreateComponent,
  PatientRequestAccountabilityCreateDialogData,
} from './patient-request-accountability-create.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestAccountabilityCreateComponent', () => {
  let component: PatientRequestAccountabilityCreateComponent;
  let fixture: ComponentFixture<PatientRequestAccountabilityCreateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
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
    patient_request: {
      id: 55,
    } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestAccountabilityCreateDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestAccountabilityCreateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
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

  beforeEach(async () => {
    broadcastChannelMock = new MockBroadcastChannel();
    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return broadcastChannelMock;
      })
    );

    accountabilityServiceMock = {
      createAccountability: vi.fn(),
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

  it('deve criar o componente, abrir BroadcastChannel e inicializar createAccountabilityForm inválido', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-accountabilities-channel');
    expect(component['createAccountabilityForm']).toBeDefined();
    expect(component['createAccountabilityForm'].invalid).toBe(true);
    expect(component['isSubmitting']()).toBe(false);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Validação do formulário', () => {
    it('deve exigir o campo name e validar formulário preenchido', () => {
      const form = component['createAccountabilityForm'];
      const nameControl = form.get('name');

      expect(nameControl?.hasError('required')).toBe(true);
      expect(form.valid).toBe(false);

      nameControl?.setValue('Prestação 01');
      expect(nameControl?.hasError('required')).toBe(false);
      expect(form.valid).toBe(true);
    });
  });

  describe('Envio do formulário (onSubmit)', () => {
    it('não deve chamar createAccountability e deve marcar campos como tocados quando formulário for inválido', () => {
      component['onSubmit']();

      expect(accountabilityServiceMock.createAccountability).not.toHaveBeenCalled();
      expect(component['createAccountabilityForm'].get('name')?.touched).toBe(true);
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('não deve chamar createAccountability quando requestId estiver ausente', async () => {
      await createComponent(null);
      component['createAccountabilityForm'].patchValue({ name: 'Prestação Sem Request' });

      component['onSubmit']();

      expect(accountabilityServiceMock.createAccountability).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve desabilitar o formulário enquanto envia, evitar disparo duplicado, notificar canal e fechar dialog no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      accountabilityServiceMock.createAccountability.mockReturnValue(pending$.asObservable());

      component['createAccountabilityForm'].patchValue({ name: 'Prestação Inicial' });

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['createAccountabilityForm'].disabled).toBe(true);
      expect(accountabilityServiceMock.createAccountability).toHaveBeenCalledWith(55, {
        name: 'Prestação Inicial',
      });

      // Evita disparo duplicado enquanto já está enviando
      component['onSubmit']();
      expect(accountabilityServiceMock.createAccountability).toHaveBeenCalledTimes(1);

      pending$.next({ message: 'Prestação cadastrada!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['createAccountabilityForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Prestação cadastrada!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      accountabilityServiceMock.createAccountability.mockReturnValue(of({} as ApiResponse));

      component['createAccountabilityForm'].patchValue({ name: 'Prestação Padrão' });

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Prestação de contas criada com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      component['createAccountabilityForm'].patchValue({ name: 'Prestação Erro' });

      accountabilityServiceMock.createAccountability.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Já existe prestação com este nome.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Já existe prestação com este nome.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
      expect(component['createAccountabilityForm'].enabled).toBe(true);

      accountabilityServiceMock.createAccountability.mockReturnValueOnce(
        throwError(() => new Error('Falha de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao criar a prestação de contas.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});