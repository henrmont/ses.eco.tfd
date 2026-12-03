// src/app/tfd/components/patient-request-travels/travel-passenger-delete/travel-passenger-delete.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  TravelPassengerDeleteComponent,
  TravelPassengerDeleteDialogData,
} from './travel-passenger-delete.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { TravelPassenger } from '../../../models/travel-passenger.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('TravelPassengerDeleteComponent', () => {
  let component: TravelPassengerDeleteComponent;
  let fixture: ComponentFixture<TravelPassengerDeleteComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let travelServiceMock: {
    deletePassenger: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: TravelPassengerDeleteDialogData = {
    passenger: {
      id: 77,
      patient: { name: 'Maria Paciente' },
      escort: { name: 'Pedro Acompanhante' },
      name: 'Nome Direto',
    } as unknown as TravelPassenger,
  };

  async function createComponent(
    dialogData: TravelPassengerDeleteDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [TravelPassengerDeleteComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestTravelService, useValue: travelServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(TravelPassengerDeleteComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(TravelPassengerDeleteComponent);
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

    travelServiceMock = {
      deletePassenger: vi.fn(),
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

  it('deve criar o componente, abrir BroadcastChannel e expor passengerId e passengerName', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['passengerId']()).toBe(77);
    expect(component['passengerName']()).toBe('Maria Paciente');
    expect(component['isSubmitting']()).toBe(false);
  });

  it('deve resolver passengerName de escort, name direto ou "Não informado" quando ausente', async () => {
    await createComponent({
      passenger: {
        id: 78,
        escort: { name: 'Pedro Acompanhante' },
        name: 'Nome Direto',
      } as unknown as TravelPassenger,
    });
    expect(component['passengerName']()).toBe('Pedro Acompanhante');

    await createComponent({
      passenger: {
        id: 79,
        name: 'Nome Direto',
      } as unknown as TravelPassenger,
    });
    expect(component['passengerName']()).toBe('Nome Direto');

    await createComponent({
      passenger: { id: 80 } as unknown as TravelPassenger,
    });
    expect(component['passengerName']()).toBe('Não informado');

    await createComponent(null);
    expect(component['passengerId']()).toBeNull();
    expect(component['passengerName']()).toBe('Não informado');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Remoção do Passageiro (onSubmit)', () => {
    it('deve exibir mensagem e não chamar deletePassenger quando passengerId estiver ausente', async () => {
      await createComponent(null);

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador do passageiro não encontrado.'
      );
      expect(travelServiceMock.deletePassenger).not.toHaveBeenCalled();
    });

    it('deve gerenciar isSubmitting, exibir mensagem, notificar canal e fechar dialog no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      travelServiceMock.deletePassenger.mockReturnValue(pending$.asObservable());

      component['onSubmit']();

      expect(component['isSubmitting']()).toBe(true);
      expect(travelServiceMock.deletePassenger).toHaveBeenCalledWith(77);

      pending$.next({ message: 'Passageiro excluído!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Passageiro excluído!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      travelServiceMock.deletePassenger.mockReturnValue(of({} as ApiResponse));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Passageiro removido com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      travelServiceMock.deletePassenger.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Passageiro possui emissão vinculada.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Passageiro possui emissão vinculada.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      travelServiceMock.deletePassenger.mockReturnValueOnce(
        throwError(() => new Error('Falha de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao tentar remover o passageiro.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});