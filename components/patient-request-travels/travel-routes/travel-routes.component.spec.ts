// src/app/tfd/components/patient-request-travels/travel-routes/travel-routes.component.spec.ts
import { Overlay } from '@angular/cdk/overlay';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Role } from '../../../../core/models/role.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';
import { TravelRoute } from '../../../models/travel-route.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';
import { TravelRouteCreateComponent } from '../travel-route-create/travel-route-create.component';
import { TravelRouteDeleteComponent } from '../travel-route-delete/travel-route-delete.component';
import { TravelRouteDetailComponent } from '../travel-route-detail/travel-route-detail.component';
import { TravelRouteUpdateComponent } from '../travel-route-update/travel-route-update.component';
import { TravelRoutesComponent } from './travel-routes.component';

type TravelRoutesDialogData = {
  travel?: PatientRequestTravel;
  route?: TravelRoute;
  roles?: Role[];
};

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('TravelRoutesComponent', () => {
  let component: TravelRoutesComponent;
  let fixture: ComponentFixture<TravelRoutesComponent>;

  let channelInstance: MockBroadcastChannel;
  let travelServiceMock: {
    getRoutes: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogMock: {
    open: ReturnType<typeof vi.fn>;
  };
  let overlayMock: {
    scrollStrategies: {
      noop: ReturnType<typeof vi.fn>;
    };
  };
  let noopStrategyMock: unknown;

  const sampleTravel = { id: 55 } as unknown as PatientRequestTravel;
  const sampleRoute: TravelRoute = {
    id: 10,
    origin: 'Cuiabá',
    destination: 'Brasília',
    distance: 1130,
  } as unknown as TravelRoute;

  const baseDialogData: TravelRoutesDialogData = {
    travel: sampleTravel,
    roles: [
      { permissions: [{ name: 'travel-routes.create' }] },
      { permissions: [{ name: 'travel-routes.delete' }] },
    ] as unknown as Role[],
  };

  async function createComponent(
    dialogData: TravelRoutesDialogData | null = null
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
        imports: [TravelRoutesComponent],
        providers: [
          { provide: PatientRequestTravelService, useValue: travelServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialog, useValue: dialogMock },
          { provide: Overlay, useValue: overlayMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideProvider(MatDialog, { useValue: dialogMock })
      .overrideProvider(Overlay, { useValue: overlayMock })
      .overrideComponent(TravelRoutesComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(TravelRoutesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    travelServiceMock = {
      getRoutes: vi.fn().mockReturnValue(of([sampleRoute])),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogMock = {
      open: vi.fn().mockReturnValue({
        afterClosed: () => of(false),
      }),
    };

    noopStrategyMock = { type: 'noop-strategy' };
    overlayMock = {
      scrollStrategies: {
        noop: vi.fn(() => noopStrategyMock),
      },
    };

    await createComponent(baseDialogData);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir BroadcastChannel, carregar rotas e sincronizar dataSource, footerColumns e totalDistance', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['travelId']()).toBe(55);
    expect(component['roles']()).toEqual(baseDialogData.roles);
    expect(component['isLoading']()).toBe(false);
    expect(travelServiceMock.getRoutes).toHaveBeenCalledWith(55);
    expect(component['routesList']()).toEqual([sampleRoute]);
    expect(component['dataSource'].data).toEqual([sampleRoute]);
    expect(component['footerColumns']()).toEqual(component['displayedColumns']);
    expect(component['totalDistance']()).toBe(1130);
  });

  it('deve encerrar isLoading sem chamar serviço quando travelId estiver ausente e aplicar valores padrão em roles/footerColumns', async () => {
    travelServiceMock.getRoutes.mockClear();
    await createComponent({});

    expect(component['travelId']()).toBeNull();
    expect(component['roles']()).toEqual([]);
    expect(component['isLoading']()).toBe(false);
    expect(component['routesList']()).toEqual([]);
    expect(component['footerColumns']()).toEqual([]);
    expect(component['totalDistance']()).toBe(0);
    expect(travelServiceMock.getRoutes).not.toHaveBeenCalled();

    travelServiceMock.getRoutes.mockClear();
    await createComponent(null);
    expect(component['travelId']()).toBeNull();
    expect(component['isLoading']()).toBe(false);
    expect(travelServiceMock.getRoutes).not.toHaveBeenCalled();
  });

  it('deve fechar o BroadcastChannel ao destruir o componente e ignorar falha caso close lance erro', () => {
    channelInstance.close.mockImplementationOnce(() => {
      throw new Error('Erro ao fechar canal');
    });

    expect(() => fixture.destroy()).not.toThrow();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('checkPermissions() e cálculo de totalDistance', () => {
    it('deve retornar false quando a permissão existir e true quando estiver ausente', () => {
      expect(component['checkPermissions']('travel-routes.create')).toBe(false);
      expect(component['checkPermissions']('travel-routes.delete')).toBe(false);
      expect(component['checkPermissions']('travel-routes.update')).toBe(true);
    });

    it('deve somar distâncias numéricas, formatadas com vírgula/ponto e ignorar valores inválidos ou não numéricos', () => {
      component['routesList'].set([
        { distance: 250.5 } as unknown as TravelRoute,
        { distance: '1.250,75' } as unknown as TravelRoute,
        { distance: '400,25' } as unknown as TravelRoute,
        { distance: '   ' } as unknown as TravelRoute,
        { distance: 'nao-numerico' } as unknown as TravelRoute,
        { distance: Number.NaN } as unknown as TravelRoute,
        { distance: null } as unknown as TravelRoute,
      ]);
      fixture.detectChanges();

      expect(component['totalDistance']()).toBeCloseTo(1901.5, 5);
    });
  });

  describe('Carregamento de rotas e BroadcastChannel', () => {
    it('deve aceitar resposta em formato { data: TravelRoute[] } e fallback vazio em formato inesperado', async () => {
      const secondRoute = { id: 20, distance: 500 } as unknown as TravelRoute;
      travelServiceMock.getRoutes.mockReturnValueOnce(of({ data: [secondRoute] }));
      await createComponent(baseDialogData);

      expect(component['routesList']()).toEqual([secondRoute]);
      expect(component['totalDistance']()).toBe(500);

      travelServiceMock.getRoutes.mockReturnValueOnce(of({ unexpected: true }));
      await createComponent(baseDialogData);
      expect(component['routesList']()).toEqual([]);
      expect(component['footerColumns']()).toEqual([]);
    });

    it('deve exibir mensagem de erro do backend ou fallback e limpar routesList em caso de falha', async () => {
      travelServiceMock.getRoutes.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Falha específica ao listar rotas.' } }))
      );
      await createComponent(baseDialogData);
      expect(component['routesList']()).toEqual([]);
      expect(component['isLoading']()).toBe(false);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Falha específica ao listar rotas.'
      );

      travelServiceMock.getRoutes.mockReturnValueOnce(throwError(() => new Error('Erro de rede')));
      await createComponent(baseDialogData);
      expect(component['routesList']()).toEqual([]);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Não foi possível carregar as rotas da viagem.'
      );
    });

    it('deve recarregar rotas ao receber mensagem "update" no BroadcastChannel e ignorar outras mensagens', () => {
      const updatedList = [{ id: 30, distance: 800 } as unknown as TravelRoute];
      travelServiceMock.getRoutes.mockReturnValueOnce(of(updatedList));

      channelInstance.onmessage?.({ data: 'outro-evento' } as MessageEvent<string>);
      expect(travelServiceMock.getRoutes).toHaveBeenCalledTimes(1);

      channelInstance.onmessage?.({ data: 'update' } as MessageEvent<string>);
      fixture.detectChanges();
      expect(travelServiceMock.getRoutes).toHaveBeenCalledTimes(2);
      expect(travelServiceMock.getRoutes).toHaveBeenLastCalledWith(55);
      expect(component['totalDistance']()).toBe(800);
    });
  });

  describe('Modais de rota (create, detail, update, delete)', () => {
    it('deve abrir TravelRouteCreateComponent, atualizar lista e notificar canal quando fechar com resultado truthy', () => {
      const afterClosed$ = new Subject<boolean>();
      dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });

      const refreshedList = [{ id: 99, distance: 350 } as unknown as TravelRoute];
      travelServiceMock.getRoutes.mockReturnValueOnce(of(refreshedList));

      component['travelRouteCreate']();

      expect(dialogMock.open).toHaveBeenCalledWith(TravelRouteCreateComponent, {
        width: '800px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { travel: sampleTravel },
      });

      afterClosed$.next(false);
      expect(travelServiceMock.getRoutes).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();

      afterClosed$.next(true);
      afterClosed$.complete();
      fixture.detectChanges();

      expect(travelServiceMock.getRoutes).toHaveBeenCalledTimes(2);
      expect(component['totalDistance']()).toBe(350);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
    });

    it('não deve recarregar rotas nem postar no canal quando requiresRefresh=false mesmo com resultado truthy', () => {
      const afterClosed$ = new Subject<boolean>();
      dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });

      component['travelRouteDetail'](sampleRoute);

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(travelServiceMock.getRoutes).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir os dialogs de detalhe, atualização e exclusão com os respectivos parâmetros', () => {
      component['travelRouteDetail'](sampleRoute);
      expect(dialogMock.open).toHaveBeenLastCalledWith(TravelRouteDetailComponent, {
        width: '800px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { route: sampleRoute },
      });

      component['travelRouteUpdate'](sampleRoute);
      expect(dialogMock.open).toHaveBeenLastCalledWith(TravelRouteUpdateComponent, {
        width: '800px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { route: sampleRoute },
      });

      component['travelRouteDelete'](sampleRoute);
      expect(dialogMock.open).toHaveBeenLastCalledWith(TravelRouteDeleteComponent, {
        width: '400px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { route: sampleRoute },
      });
    });

    it('deve atualizar lista e notificar canal ao confirmar exclusão em TravelRouteDeleteComponent', () => {
      const afterClosed$ = new Subject<boolean>();
      dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });
      travelServiceMock.getRoutes.mockReturnValueOnce(of([]));

      component['travelRouteDelete'](sampleRoute);

      afterClosed$.next(true);
      afterClosed$.complete();
      fixture.detectChanges();

      expect(travelServiceMock.getRoutes).toHaveBeenCalledTimes(2);
      expect(component['routesList']()).toEqual([]);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
    });
  });
});