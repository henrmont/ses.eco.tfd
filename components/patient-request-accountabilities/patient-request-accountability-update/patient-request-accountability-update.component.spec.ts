// src/app/tfd/components/patient-request-accountabilities/patient-request-accountability-update/patient-request-accountability-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestAccountabilityUpdateComponent,
  PatientRequestAccountabilityUpdateDialogData,
} from './patient-request-accountability-update.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestAccountability } from '../../../models/patient-request-accountability.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestAccountabilityUpdateComponent', () => {
  let component: PatientRequestAccountabilityUpdateComponent;
  let fixture: ComponentFixture<PatientRequestAccountabilityUpdateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let accountabilityServiceMock: {
    updateAccountability: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientRequestAccountabilityUpdateDialogData = {
    accountability: {
      id: 88,
      name: 'Prestação Original',
    } as unknown as PatientRequestAccountability,
  };

  async function createComponent(
    dialogData: PatientRequestAccountabilityUpdateDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestAccountabilityUpdateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestAccountabilityService, useValue: accountabilityServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestAccountabilityUpdateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestAccountabilityUpdateComponent);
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
      updateAccountability: vi.fn(),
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

  it('deve criar o componente, abrir BroadcastChannel e inicializar formulário com nome existente', async () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-accountabilities-channel');
    expect(component['updateAccountabilityForm']).toBeDefined();
    expect(component['updateAccountabilityForm'].getRawValue()).toEqual({
      name: 'Prestação Original',
    });
    expect(component['updateAccountabilityForm'].valid).toBe(true);
    expect(component['isSubmitting']()).toBe(false);

    await createComponent(null);
    expect(component['updateAccountabilityForm'].getRawValue()).toEqual({ name: null });
    expect(component['updateAccountabilityForm'].invalid).toBe(true);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Validação do formulário', () => {
    it('deve exigir o campo name e validar quando preenchido', () => {
      const form = component['updateAccountabilityForm'];
      const nameControl = form.get('name');

      nameControl?.setValue(null);
      expect(nameControl?.hasError('required')).toBe(true);
      expect(form.valid).toBe(false);

      nameControl?.setValue('Prestação Atualizada');
      expect(nameControl?.hasError('required')).toBe(false);
      expect(form.valid).toBe(true);
    });
  });

  describe('Envio do formulário (onSubmit)', () => {
    it('deve exibir mensagem e não chamar updateAccountability quando accountabilityId estiver ausente', async () => {
      await createComponent(null);
      component['updateAccountabilityForm'].patchValue({ name: 'Sem ID' });

      component['onSubmit']();

      expect(accountabilityServiceMock.updateAccountability).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da prestação de contas não encontrado.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('não deve chamar updateAccountability e deve marcar campos como tocados quando formulário for inválido', () => {
      component['updateAccountabilityForm'].patchValue({ name: null });

      component['onSubmit']();

      expect(accountabilityServiceMock.updateAccountability).not.toHaveBeenCalled();
      expect(component['updateAccountabilityForm'].get('name')?.touched).toBe(true);
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve desabilitar o formulário enquanto envia, evitar disparo duplicado, notificar canal e fechar dialog no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      accountabilityServiceMock.updateAccountability.mockReturnValue(pending$.asObservable());

      component['updateAccountabilityForm'].patchValue({ name: 'Prestação Editada' });

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['updateAccountabilityForm'].disabled).toBe(true);
      expect(accountabilityServiceMock.updateAccountability).toHaveBeenCalledWith(88, {
        name: 'Prestação Editada',
      });

      // Evita disparo duplicado enquanto já está enviando
      component['onSubmit']();
      expect(accountabilityServiceMock.updateAccountability).toHaveBeenCalledTimes(1);

      pending$.next({ message: 'Prestação salva com sucesso!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['updateAccountabilityForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Prestação salva com sucesso!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      accountabilityServiceMock.updateAccountability.mockReturnValue(of({} as ApiResponse));

      component['updateAccountabilityForm'].patchValue({ name: 'Prestação Padrão' });

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Prestação de contas atualizada com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      component['updateAccountabilityForm'].patchValue({ name: 'Prestação Erro' });

      accountabilityServiceMock.updateAccountability.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Nome já está em uso.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Nome já está em uso.');
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
      expect(component['updateAccountabilityForm'].enabled).toBe(true);

      accountabilityServiceMock.updateAccountability.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao atualizar a prestação de contas.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});