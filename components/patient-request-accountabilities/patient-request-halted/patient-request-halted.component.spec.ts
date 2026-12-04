// src/app/tfd/components/patient-request-accountabilities/patient-request-halted/patient-request-halted.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestHaltedComponent,
  PatientRequestHaltedDialogData,
} from './patient-request-halted.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestHaltedComponent', () => {
  let component: PatientRequestHaltedComponent;
  let fixture: ComponentFixture<PatientRequestHaltedComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let accountabilityServiceMock: {
    haltedPatientRequest: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientRequestHaltedDialogData = {
    patient_request: {
      id: 55,
    } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestHaltedDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestHaltedComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestAccountabilityService, useValue: accountabilityServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestHaltedComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestHaltedComponent);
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
      haltedPatientRequest: vi.fn(),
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

  it('deve criar o componente, abrir BroadcastChannel e iniciar isSubmitting como false', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-accountabilities-channel');
    expect(component['isSubmitting']()).toBe(false);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Sobrestamento da solicitação (onSubmit)', () => {
    it('deve exibir mensagem e não chamar haltedPatientRequest quando patientRequestId estiver ausente', async () => {
      await createComponent(null);

      component['onSubmit']();

      expect(accountabilityServiceMock.haltedPatientRequest).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação inválido.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve gerenciar isSubmitting, evitar disparo duplicado, notificar canal e fechar dialog no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      accountabilityServiceMock.haltedPatientRequest.mockReturnValue(pending$.asObservable());

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(accountabilityServiceMock.haltedPatientRequest).toHaveBeenCalledWith(55);

      // Evita disparo duplicado enquanto já está enviando
      component['onSubmit']();
      expect(accountabilityServiceMock.haltedPatientRequest).toHaveBeenCalledTimes(1);

      pending$.next({ message: 'Solicitação sobrestada!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Solicitação sobrestada!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      accountabilityServiceMock.haltedPatientRequest.mockReturnValue(of({} as ApiResponse));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Status de sobrestamento atualizado!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      accountabilityServiceMock.haltedPatientRequest.mockReturnValueOnce(
        throwError(() => ({
          error: { message: 'Solicitação não pode ser sobrestada neste status.' },
        }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação não pode ser sobrestada neste status.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      accountabilityServiceMock.haltedPatientRequest.mockReturnValueOnce(
        throwError(() => new Error('Falha de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro operacional ao atualizar o sobrestamento.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});