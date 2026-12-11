// src/app/tfd/components/patient-request-travels/travel-route-delete/travel-route-delete.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { TravelRoute } from '../../../models/travel-route.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';
import { TravelRouteDeleteComponent } from './travel-route-delete.component';

interface TravelRouteDeleteDialogData {
  route?: TravelRoute;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('TravelRouteDeleteComponent', () => {
  let component: TravelRouteDeleteComponent;
  let fixture: ComponentFixture<TravelRouteDeleteComponent>;

  let channelInstance: MockBroadcastChannel;
  let travelServiceMock: {
    deleteRoute: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: TravelRouteDeleteDialogData = {
    route: {
      id: 44,
      origin: '  Cuiabá  ',
      destination: '  São Paulo  ',
    } as unknown as TravelRoute,
  };

  async function createComponent(
    dialogData: TravelRouteDeleteDialogData | null,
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
        imports: [TravelRouteDeleteComponent],
        providers: [
          { provide: PatientRequestTravelService, useValue: travelServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(TravelRouteDeleteComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(TravelRouteDeleteComponent);
    component = fixture.componentInstance;

    if (!options?.skipInitialDetectChanges) {
      fixture.detectChanges();
    }
  }

  beforeEach(async () => {
    travelServiceMock = {
      deleteRoute: vi.fn(),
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

  it('deve criar o componente, abrir BroadcastChannel e resolver routeId e routeDescription', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['routeId']()).toBe(44);
    expect(component['routeDescription']()).toBe('Cuiabá para São Paulo');
  });

  it('deve aplicar fallbacks em routeDescription e retornar routeId nulo quando route ou id faltarem', async () => {
    await createComponent({
      route: {
        origin: '   ',
        destination: '',
      } as unknown as TravelRoute,
    });
    expect(component['routeId']()).toBeNull();
    expect(component['routeDescription']()).toBe(
      'Origem não informada para Destino não informado'
    );

    await createComponent({});
    expect(component['routeId']()).toBeNull();
    expect(component['routeDescription']()).toBe(
      'Origem não informada para Destino não informado'
    );

    await createComponent(null);
    expect(component['routeId']()).toBeNull();
    expect(component['routeDescription']()).toBe(
      'Origem não informada para Destino não informado'
    );
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('onSubmit()', () => {
    it('deve exibir mensagem de ID não encontrado quando routeId estiver ausente', async () => {
      await createComponent({});

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da rota não encontrado.'
      );
      expect(travelServiceMock.deleteRoute).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve controlar isSubmitting, exibir mensagem, notificar canal e fechar dialog no sucesso', () => {
      const response$ = new Subject<ApiResponse>();
      travelServiceMock.deleteRoute.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(travelServiceMock.deleteRoute).toHaveBeenCalledWith(44);

      response$.next({ message: 'Rota excluída pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Rota excluída pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response.message não vier preenchida', () => {
      travelServiceMock.deleteRoute.mockReturnValueOnce(of({} as ApiResponse));

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Rota removida com sucesso!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e resetar isSubmitting em caso de falha', () => {
      travelServiceMock.deleteRoute
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Rota vinculada a passageiro.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Rota vinculada a passageiro.'
      );
      expect(component['isSubmitting']()).toBe(false);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao tentar remover a rota.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});