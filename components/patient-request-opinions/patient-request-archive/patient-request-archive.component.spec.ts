// src/app/tfd/components/patient-request-opinions/patient-request-archive/patient-request-archive.component.spec.ts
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
import { PatientRequestArchiveComponent } from './patient-request-archive.component';

type PatientRequestArchiveDialogData = {
  patient_request?: PatientRequest;
  type?: OpinionAreaType;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestArchiveComponent', () => {
  let component: PatientRequestArchiveComponent;
  let fixture: ComponentFixture<PatientRequestArchiveComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let opinionServiceMock: {
    archivePatientRequest: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  async function createComponent(
    dialogData: PatientRequestArchiveDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestArchiveComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestOpinionService, useValue: opinionServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestArchiveComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestArchiveComponent);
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
      archivePatientRequest: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent({
      type: 'medical',
      patient_request: {
        id: 88,
        report: {
          patient_care: {
            patient: {
              name: '  Carlos Eduardo  ',
            },
          },
        },
      } as unknown as PatientRequest,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir o BroadcastChannel e inicializar estados e computeds', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['patientName']()).toBe('Carlos Eduardo');
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-opinions-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Computed patientName', () => {
    it('deve retornar fallback "Não informado" quando nome estiver vazio ou ausente', async () => {
      await createComponent({
        type: 'medical',
        patient_request: {
          id: 88,
          report: {
            patient_care: {
              patient: { name: '   ' },
            },
          },
        } as unknown as PatientRequest,
      });
      expect(component['patientName']()).toBe('Não informado');

      await createComponent({
        type: 'medical',
        patient_request: { id: 88 } as unknown as PatientRequest,
      });
      expect(component['patientName']()).toBe('Não informado');

      await createComponent(null);
      expect(component['patientName']()).toBe('Não informado');
    });
  });

  describe('Arquivamento da solicitação (onSubmit)', () => {
    it('deve exibir mensagem de erro e não chamar serviço quando patientRequestId ou type estiverem ausentes', async () => {
      await createComponent({
        type: 'medical',
        patient_request: {} as PatientRequest,
      });
      component['onSubmit']();

      await createComponent({
        patient_request: { id: 88 } as PatientRequest,
      });
      component['onSubmit']();

      await createComponent(null);
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(3);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação ou perfil inválido.'
      );
      expect(opinionServiceMock.archivePatientRequest).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve arquivar solicitação com sucesso, exibir mensagem, notificar BroadcastChannel e fechar dialog com true', () => {
      opinionServiceMock.archivePatientRequest.mockReturnValue(
        of({ message: 'Solicitação arquivada!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(opinionServiceMock.archivePatientRequest).toHaveBeenCalledWith('medical', 88);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Solicitação arquivada!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', () => {
      opinionServiceMock.archivePatientRequest.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação arquivada com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou padrão ao falhar arquivamento e reverter isSubmitting', () => {
      opinionServiceMock.archivePatientRequest
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Solicitação já arquivada.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Falha de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação já arquivada.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar arquivar a solicitação.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});