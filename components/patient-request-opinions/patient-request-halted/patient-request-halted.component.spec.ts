// src/app/tfd/components/patient-request-opinions/patient-request-halted/patient-request-halted.component.spec.ts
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
import { PatientRequestHaltedComponent } from './patient-request-halted.component';

type PatientRequestHaltedDialogData = {
  patient_request?: PatientRequest;
  type?: OpinionAreaType;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestHaltedComponent', () => {
  let component: PatientRequestHaltedComponent;
  let fixture: ComponentFixture<PatientRequestHaltedComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let opinionServiceMock: {
    haltedPatientRequest: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  async function createComponent(
    dialogData: PatientRequestHaltedDialogData | null = null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestHaltedComponent],
        providers: [
          { provide: PatientRequestOpinionService, useValue: opinionServiceMock },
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

    opinionServiceMock = {
      haltedPatientRequest: vi.fn(),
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
        id: 50,
        is_medical_bookmark: true,
        is_social_bookmark: false,
        report: {
          patient_care: {
            patient: {
              name: '  Maria Aparecida  ',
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
    expect(component['patientName']()).toBe('Maria Aparecida');
    expect(component['isBookmark']()).toBe(true);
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
          id: 50,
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
        patient_request: { id: 50 } as unknown as PatientRequest,
      });
      expect(component['patientName']()).toBe('Não informado');

      await createComponent(null);
      expect(component['patientName']()).toBe('Não informado');
    });
  });

  describe('Computed isBookmark', () => {
    it('deve refletir is_medical_bookmark quando type for "medical" e is_social_bookmark caso contrário', async () => {
      await createComponent({
        type: 'medical',
        patient_request: {
          id: 50,
          is_medical_bookmark: false,
          is_social_bookmark: true,
        } as unknown as PatientRequest,
      });
      expect(component['isBookmark']()).toBe(false);

      await createComponent({
        type: 'social',
        patient_request: {
          id: 50,
          is_medical_bookmark: false,
          is_social_bookmark: true,
        } as unknown as PatientRequest,
      });
      expect(component['isBookmark']()).toBe(true);

      await createComponent({
        type: 'social',
        patient_request: {
          id: 50,
          is_social_bookmark: false,
        } as unknown as PatientRequest,
      });
      expect(component['isBookmark']()).toBe(false);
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
        patient_request: { id: 50 } as PatientRequest,
      });
      component['onSubmit']();

      await createComponent(null);
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(3);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação ou perfil inválido.'
      );
      expect(opinionServiceMock.haltedPatientRequest).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve atualizar sobrestamento com mensagem da API, notificar BroadcastChannel e fechar dialog', () => {
      opinionServiceMock.haltedPatientRequest.mockReturnValue(
        of({ message: 'Sobrestamento alterado!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(opinionServiceMock.haltedPatientRequest).toHaveBeenCalledWith('medical', 50);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Sobrestamento alterado!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', async () => {
      await createComponent({
        type: 'social',
        patient_request: { id: 51 } as PatientRequest,
      });
      opinionServiceMock.haltedPatientRequest.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(opinionServiceMock.haltedPatientRequest).toHaveBeenCalledWith('social', 51);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Status de sobrestamento atualizado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de erro do backend ou padrão em caso de falha e reverter isSubmitting', () => {
      opinionServiceMock.haltedPatientRequest
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Não é possível sobrestar.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Falha de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Não é possível sobrestar.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar atualizar o sobrestamento da solicitação.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});