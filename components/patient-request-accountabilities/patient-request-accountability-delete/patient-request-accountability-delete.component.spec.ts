// src/app/tfd/components/patient-request-accountabilities/patient-request-accountability-delete/patient-request-accountability-delete.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestAccountabilityDeleteComponent,
  PatientRequestAccountabilityDeleteDialogData,
} from './patient-request-accountability-delete.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestAccountability } from '../../../models/patient-request-accountability.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestAccountabilityDeleteComponent', () => {
  let component: PatientRequestAccountabilityDeleteComponent;
  let fixture: ComponentFixture<PatientRequestAccountabilityDeleteComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let accountabilityServiceMock: {
    deleteAccountability: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientRequestAccountabilityDeleteDialogData = {
    accountability: {
      id: 88,
      name: 'Prestação Principal',
    } as unknown as PatientRequestAccountability,
  };

  async function createComponent(
    dialogData: PatientRequestAccountabilityDeleteDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestAccountabilityDeleteComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestAccountabilityService, useValue: accountabilityServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestAccountabilityDeleteComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestAccountabilityDeleteComponent);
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
      deleteAccountability: vi.fn(),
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

  it('deve criar o componente, abrir BroadcastChannel e computar accountabilityName corretamente', async () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-accountabilities-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['accountabilityName']()).toBe('Prestação Principal');

    await createComponent({
      accountability: { id: 89 } as unknown as PatientRequestAccountability,
    });
    expect(component['accountabilityName']()).toBe('Não informado');

    await createComponent(null);
    expect(component['accountabilityName']()).toBe('Não informado');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Exclusão da prestação de contas (onSubmit)', () => {
    it('deve exibir mensagem e não chamar deleteAccountability quando accountabilityId estiver ausente', async () => {
      await createComponent(null);

      component['onSubmit']();

      expect(accountabilityServiceMock.deleteAccountability).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da prestação de contas não encontrado.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve gerenciar isSubmitting, evitar disparo duplicado, notificar canal e fechar dialog no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      accountabilityServiceMock.deleteAccountability.mockReturnValue(pending$.asObservable());

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(accountabilityServiceMock.deleteAccountability).toHaveBeenCalledWith(88);

      // Evita disparo duplicado enquanto já está enviando
      component['onSubmit']();
      expect(accountabilityServiceMock.deleteAccountability).toHaveBeenCalledTimes(1);

      pending$.next({ message: 'Prestação excluída com sucesso!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Prestação excluída com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      accountabilityServiceMock.deleteAccountability.mockReturnValue(of({} as ApiResponse));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Prestação de contas removida com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      accountabilityServiceMock.deleteAccountability.mockReturnValueOnce(
        throwError(() => ({
          error: { message: 'Prestação possui diárias ou requerimentos vinculados.' },
        }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Prestação possui diárias ou requerimentos vinculados.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      accountabilityServiceMock.deleteAccountability.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao tentar remover a prestação de contas.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});