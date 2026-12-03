// src/app/tfd/components/patient-request-travels/travel-routes/travel-routes.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  TravelRoutesComponent,
  TravelRoutesDialogData,
} from './travel-routes.component';
import { Role } from '../../../../core/models/role.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';
import { TravelRoute } from '../../../models/travel-route.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';
import { TravelRouteCreateComponent } from '../travel-route-create/travel-route-create.component';
import { TravelRouteDeleteComponent } from '../travel-route-delete/travel-route-delete.component';
import { TravelRouteDetailComponent } from '../travel-route-detail/travel-route-detail.component';
import { TravelRouteUpdateComponent } from '../travel-route-update/travel-route-update.component';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
}

describe('TravelRoutesComponent', () => {
  let component: TravelRoutesComponent;
  let fixture: ComponentFixture<TravelRoutesComponent>;
  let dialogOpenSpy: ReturnType<typeof vi.spyOn>;

  let broadcastChannelMock: MockBroadcastChannel;
  let travelServiceMock: {
    getRoutes: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };

  const sampleRoutes: TravelRoute[] = [
    {
      id: 1,
      origin: 'Cuiabá',
      destination: 'Brasília',
      distance: 1130,
    } as unknown as TravelRoute,
    {
      id: 2,
      origin: 'Brasília',
      destination: 'São Paulo',
      distance: 870,
    } as unknown as TravelRoute,
  ];

  const baseDialogData: TravelRoutesDialogData = {
    travel: {
      id: 33,
    } as unknown as PatientRequestTravel,
    roles: [
      {
        permissions: [{ name: 'routes.create' }],
      } as unknown as Role,
    ],
  };

  async function createComponent(
    dialogData: TravelRoutesDialogData | null = baseDialogData,
    options?: {
      routes?: TravelRoute[];
      dialogAfterClosedValue?: unknown;
    }
  ): Promise<void> {
    if (options?.routes !== undefined) {
      travelServiceMock.getRoutes.mockReturnValue(of(options.routes));
    }

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [TravelRoutesComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestTravelService, useValue: travelServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(TravelRoutesComponent, {
        set: { template: '' },
      })
      .compileComponents();

    const afterClosedValue = options?.dialogAfterClosedValue ?? undefined;
    dialogOpenSpy = vi.spyOn(MatDialog.prototype, 'open').mockReturnValue({
      afterClosed: () => of(afterClosedValue),
    } as unknown as MatDialogRef<unknown>);

    fixture = TestBed.createComponent(TravelRoutesComponent);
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
      getRoutes: vi.fn(() => of(sampleRoutes)),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    await createComponent();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir BroadcastChannel, carregar rotas e calcular distância total', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(travelServiceMock.getRoutes).toHaveBeenCalledTimes(1);
    expect(travelServiceMock.getRoutes).toHaveBeenCalledWith(33);
    expect(component['isLoading']()).toBe(false);
    expect(component['travelId']()).toBe(33);
    expect(component['routesList']()).toEqual(sampleRoutes);
    expect(component['dataSource'].data).toEqual(sampleRoutes);
    expect(component['totalDistance']()).toBe(2000);
    expect(component['footerColumns']()).toEqual(component['displayedColumns']);
  });

  it('deve tratar lista vazia e valores inválidos de distância, deixando footerColumns vazio sem rotas', async () => {
    await createComponent(baseDialogData, { routes: [] });
    expect(component['routesList']()).toEqual([]);
    expect(component['totalDistance']()).toBe(0);
    expect(component['footerColumns']()).toEqual([]);

    await createComponent(baseDialogData, {
      routes: [
        { id: 10, distance: undefined } as unknown as TravelRoute,
        { id: 11, distance: 'invalida' } as unknown as TravelRoute,
        { id: 12, distance: 500 } as unknown as TravelRoute,
      ],
    });
    expect(component['totalDistance']()).toBe(500);
    expect(component['footerColumns']()).toEqual(component['displayedColumns']);
  });

  it('deve definir isLoading como false e não chamar getRoutes quando travelId estiver ausente', async () => {
    travelServiceMock.getRoutes.mockClear();

    await createComponent(null);

    expect(travelServiceMock.getRoutes).not.toHaveBeenCalled();
    expect(component['isLoading']()).toBe(false);
    expect(component['travelId']()).toBeNull();
    expect(component['routesList']()).toEqual([]);
  });

  it('deve gerenciar isLoading durante carregamento assíncrono de rotas', async () => {
    const pending$ = new Subject<TravelRoute[]>();
    travelServiceMock.getRoutes.mockReturnValue(pending$.asObservable());

    await createComponent(baseDialogData);
    expect(component['isLoading']()).toBe(true);

    pending$.next(sampleRoutes);
    pending$.complete();
    fixture.detectChanges();

    expect(component['isLoading']()).toBe(false);
    expect(component['routesList']()).toEqual(sampleRoutes);
  });

  it('deve limpar routesList e exibir mensagem de erro ou fallback ao falhar getRoutes', async () => {
    travelServiceMock.getRoutes.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'Falha ao carregar rotas.' } }))
    );

    await createComponent(baseDialogData);
    expect(component['routesList']()).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Falha ao carregar rotas.');

    travelServiceMock.getRoutes.mockReturnValueOnce(
      throwError(() => new Error('Erro de rede'))
    );

    await createComponent(baseDialogData);
    expect(component['routesList']()).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Não foi possível carregar as rotas da viagem.'
    );
  });

  it('deve atualizar rotas ao receber "update" no BroadcastChannel e fechar canal ao destruir', () => {
    travelServiceMock.getRoutes.mockClear();
    travelServiceMock.getRoutes.mockReturnValue(of(sampleRoutes));

    broadcastChannelMock.onmessage?.({ data: 'outro' } as MessageEvent<string>);
    expect(travelServiceMock.getRoutes).not.toHaveBeenCalled();

    broadcastChannelMock.onmessage?.({ data: 'update' } as MessageEvent<string>);
    expect(travelServiceMock.getRoutes).toHaveBeenCalledTimes(1);
    expect(travelServiceMock.getRoutes).toHaveBeenCalledWith(33);

    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('checkPermissions', () => {
    it('deve retornar false quando a permissão existir e true quando não existir ou roles estiver vazio', async () => {
      expect(component['checkPermissions']('routes.create')).toBe(false);
      expect(component['checkPermissions']('routes.delete')).toBe(true);

      await createComponent({
        travel: { id: 33 } as unknown as PatientRequestTravel,
      });
      expect(component['checkPermissions']('routes.create')).toBe(true);
    });
  });

  describe('Abertura de dialogs de rotas', () => {
    it('deve abrir TravelRouteCreateComponent e atualizar/notificar canal quando retornar truthy', async () => {
      await createComponent(baseDialogData, {
        routes: sampleRoutes,
        dialogAfterClosedValue: true,
      });
      travelServiceMock.getRoutes.mockClear();

      component['travelRouteCreate']();

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        TravelRouteCreateComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: { travel: baseDialogData.travel },
        })
      );
      expect(travelServiceMock.getRoutes).toHaveBeenCalledWith(33);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('não deve atualizar ou notificar canal quando dialog fechar sem resultado truthy', async () => {
      await createComponent(baseDialogData, {
        routes: sampleRoutes,
        dialogAfterClosedValue: false,
      });
      travelServiceMock.getRoutes.mockClear();

      component['travelRouteUpdate'](sampleRoutes[0]);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        TravelRouteUpdateComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          data: { route: sampleRoutes[0] },
        })
      );
      expect(travelServiceMock.getRoutes).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir dialogs de detalhe, atualização e remoção com larguras e requiresRefresh adequados', async () => {
      await createComponent(baseDialogData, {
        routes: sampleRoutes,
        dialogAfterClosedValue: true,
      });
      travelServiceMock.getRoutes.mockClear();

      component['travelRouteDetail'](sampleRoutes[0]);
      expect(dialogOpenSpy).toHaveBeenLastCalledWith(
        TravelRouteDetailComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          data: { route: sampleRoutes[0] },
        })
      );
      expect(travelServiceMock.getRoutes).not.toHaveBeenCalled();

      component['travelRouteUpdate'](sampleRoutes[0]);
      expect(dialogOpenSpy).toHaveBeenLastCalledWith(
        TravelRouteUpdateComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          data: { route: sampleRoutes[0] },
        })
      );
      expect(travelServiceMock.getRoutes).toHaveBeenCalledTimes(1);

      component['travelRouteDelete'](sampleRoutes[1]);
      expect(dialogOpenSpy).toHaveBeenLastCalledWith(
        TravelRouteDeleteComponent,
        expect.objectContaining({
          width: '400px',
          height: 'auto',
          data: { route: sampleRoutes[1] },
        })
      );
      expect(travelServiceMock.getRoutes).toHaveBeenCalledTimes(2);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });
  });
});