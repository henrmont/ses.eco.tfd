// src/app/tfd/components/patient-request-travels/patient-request-move-from-archive/patient-request-move-from-archive.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';
import { PatientRequestMoveFromArchiveComponent } from './patient-request-move-from-archive.component';

type PatientRequestMoveFromArchiveDialogData = {
  patient_request?: PatientRequest;
};

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestMoveFromArchiveComponent', () => {
  let component: PatientRequestMoveFromArchiveComponent;
  let fixture: ComponentFixture<PatientRequestMoveFromArchiveComponent>;

  let channelInstance: MockBroadcastChannel;
  let travelServiceMock: {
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
      id: 91,
      report: {
        patient_care: {
          patient: {
            name: '  Ana Clara Souza  ',
          },
        },
      },
    } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestMoveFromArchiveDialogData | null,
    options?: { skipInitialDetectChanges?: boolean }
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
        imports: [PatientRequestMoveFromArchiveComponent],
        providers: [
          { provide: PatientRequestTravelService, useValue: travelServiceMock },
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

    if (!options?.skipInitialDetectChanges) {
      fixture.detectChanges();
    }
  }

  beforeEach(async () => {
    travelServiceMock = {
      movePatientRequestFromArchive: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel "tfd-travels-channel" e resolver patientName', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['patientName']()).toBe('Ana Clara Souza');
  });

  it('deve usar "Não informado" quando o nome do paciente estiver ausente ou em branco', async () => {
    await createComponent({
      patient_request: {
        id: 91,
        report: {
          patient_care: {
            patient: {
              name: '   ',
            },
          },
        },
      },
    } as unknown as PatientRequestMoveFromArchiveDialogData);
    expect(component['patientName']()).toBe('Não informado');

    await createComponent({
      patient_request: { id: 91 },
    } as unknown as PatientRequestMoveFromArchiveDialogData);
    expect(component['patientName']()).toBe('Não informado');

    await createComponent(null);
    expect(component['patientName']()).toBe('Não informado');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('onSubmit()', () => {
    it('deve exibir mensagem de ID inválido e não chamar o serviço quando patient_request.id estiver ausente', async () => {
      await createComponent({ patient_request: {} as PatientRequest });
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da solicitação inválido.'
      );
      expect(travelServiceMock.movePatientRequestFromArchive).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      await createComponent(null);
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(2);
      expect(travelServiceMock.movePatientRequestFromArchive).not.toHaveBeenCalled();
    });

    it('deve alternar isSubmitting, exibir mensagem do backend, notificar canal e fechar dialog no sucesso', () => {
      const response$ = new Subject<ApiResponse>();
      travelServiceMock.movePatientRequestFromArchive.mockReturnValueOnce(response$);

      component['onSubmit']();

      expect(travelServiceMock.movePatientRequestFromArchive).toHaveBeenCalledWith(91);
      expect(component['isSubmitting']()).toBe(true);

      response$.next({ message: 'Desarquivado pela API!' } as ApiResponse);
      response$.complete();

      expect(component['isSubmitting']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Desarquivado pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response.message não vier preenchida', () => {
      travelServiceMock.movePatientRequestFromArchive.mockReturnValueOnce(of({} as ApiResponse));

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação retirada do arquivo com sucesso!'
      );
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de erro do backend ou fallback e resetar isSubmitting em caso de falha', () => {
      travelServiceMock.movePatientRequestFromArchive
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Solicitação não está arquivada.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Solicitação não está arquivada.'
      );
      expect(component['isSubmitting']()).toBe(false);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao tentar retirar a solicitação do arquivo.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});