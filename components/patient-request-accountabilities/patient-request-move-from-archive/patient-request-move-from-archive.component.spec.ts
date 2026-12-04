// src/app/tfd/components/patient-request-accountabilities/patient-request-move-from-archive/patient-request-move-from-archive.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestMoveFromArchiveComponent,
  PatientRequestMoveFromArchiveDialogData,
} from './patient-request-move-from-archive.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestMoveFromArchiveComponent', () => {
  let component: PatientRequestMoveFromArchiveComponent;
  let fixture: ComponentFixture<PatientRequestMoveFromArchiveComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let accountabilityServiceMock: {
    movePatientRequestFromArchive: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientRequestMoveFromArchiveDialogData = {
    patient_request: {
      id: 55,
      report: {
        patient_care: {
          patient: {
            name: 'João da Silva',
          },
        },
      },
    } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestMoveFromArchiveDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestMoveFromArchiveComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestAccountabilityService, useValue: accountabilityServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestMoveFromArchiveComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestMoveFromArchiveComponent);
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
      movePatientRequestFromArchive: vi.fn(),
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

  it('deve criar o componente, abrir BroadcastChannel e computar patientName corretamente', async () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-accountabilities-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['patientName']()).toBe('João da Silva');

    await createComponent({
      patient_request: { id: 56 } as unknown as PatientRequest,
    });
    expect(component['patientName']()).toBe('Não informado');

    await createComponent(null);
    expect(component['patientName']()).toBe('Não informado');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Retirada do arquivo (onSubmit)', () => {
    it('deve exibir mensagem e não chamar movePatientRequestFromArchive quando requestId estiver ausente', async () => {
      await createComponent(null);

      component['onSubmit']();

      expect(accountabilityServiceMock.movePatientRequestFromArchive).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação inválido.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve gerenciar isSubmitting, evitar disparo duplicado, notificar canal e fechar dialog no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      accountabilityServiceMock.movePatientRequestFromArchive.mockReturnValue(
        pending$.asObservable()
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(accountabilityServiceMock.movePatientRequestFromArchive).toHaveBeenCalledWith(55);

      // Evita disparo duplicado enquanto já está enviando
      component['onSubmit']();
      expect(accountabilityServiceMock.movePatientRequestFromArchive).toHaveBeenCalledTimes(1);

      pending$.next({ message: 'Solicitação desarquivada!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Solicitação desarquivada!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      accountabilityServiceMock.movePatientRequestFromArchive.mockReturnValue(
        of({} as ApiResponse)
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação retirada do arquivo com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      accountabilityServiceMock.movePatientRequestFromArchive.mockReturnValueOnce(
        throwError(() => ({
          error: { message: 'Solicitação não está arquivada.' },
        }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação não está arquivada.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      accountabilityServiceMock.movePatientRequestFromArchive.mockReturnValueOnce(
        throwError(() => new Error('Falha de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar retirar a solicitação do arquivo.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});