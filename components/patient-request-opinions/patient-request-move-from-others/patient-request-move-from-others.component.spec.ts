// src/app/tfd/components/patient-request-opinions/patient-request-move-from-others/patient-request-move-from-others.component.spec.ts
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
import { PatientRequestMoveFromOthersComponent } from './patient-request-move-from-others.component';

type PatientRequestMoveFromOthersDialogData = {
  patient_request?: PatientRequest;
  type?: OpinionAreaType;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestMoveFromOthersComponent', () => {
  let component: PatientRequestMoveFromOthersComponent;
  let fixture: ComponentFixture<PatientRequestMoveFromOthersComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let opinionServiceMock: {
    movePatientRequestFromOthers: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  async function createComponent(
    dialogData: PatientRequestMoveFromOthersDialogData | null = null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestMoveFromOthersComponent],
        providers: [
          { provide: PatientRequestOpinionService, useValue: opinionServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestMoveFromOthersComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestMoveFromOthersComponent);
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
      movePatientRequestFromOthers: vi.fn(),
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
        id: 71,
        report: {
          patient_care: {
            patient: {
              name: '  Lucas Almeida  ',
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
    expect(component['patientName']()).toBe('Lucas Almeida');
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
          id: 71,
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
        patient_request: { id: 71 } as unknown as PatientRequest,
      });
      expect(component['patientName']()).toBe('Não informado');

      await createComponent(null);
      expect(component['patientName']()).toBe('Não informado');
    });
  });

  describe('onSubmit', () => {
    it('deve exibir mensagem de erro e não chamar serviço quando patient_request.id ou type estiverem ausentes', async () => {
      await createComponent({
        type: 'medical',
        patient_request: {} as PatientRequest,
      });
      component['onSubmit']();

      await createComponent({
        patient_request: { id: 71 } as PatientRequest,
      });
      component['onSubmit']();

      await createComponent(null);
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(3);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação ou perfil inválido.'
      );
      expect(opinionServiceMock.movePatientRequestFromOthers).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve movimentar solicitação com mensagem da API, notificar BroadcastChannel e fechar dialog', () => {
      opinionServiceMock.movePatientRequestFromOthers.mockReturnValue(
        of({ message: 'Solicitação movimentada!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(opinionServiceMock.movePatientRequestFromOthers).toHaveBeenCalledWith('medical', 71);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Solicitação movimentada!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', async () => {
      await createComponent({
        type: 'social',
        patient_request: { id: 72 } as PatientRequest,
      });
      opinionServiceMock.movePatientRequestFromOthers.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(opinionServiceMock.movePatientRequestFromOthers).toHaveBeenCalledWith('social', 72);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação movimentada com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de erro do backend ou padrão em caso de falha e reverter isSubmitting', () => {
      opinionServiceMock.movePatientRequestFromOthers
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Não é possível movimentar.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Falha de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Não é possível movimentar.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar movimentar a solicitação.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});