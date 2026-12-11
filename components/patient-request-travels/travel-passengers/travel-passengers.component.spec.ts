// src/app/tfd/components/patient-request-travels/travel-passengers/travel-passengers.component.spec.ts
import { Overlay } from '@angular/cdk/overlay';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Role } from '../../../../core/models/role.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';
import { TravelPassenger } from '../../../models/travel-passenger.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';
import { TravelPassengerCreateComponent } from '../travel-passenger-create/travel-passenger-create.component';
import { TravelPassengerDeleteComponent } from '../travel-passenger-delete/travel-passenger-delete.component';
import { TravelPassengerDetailComponent } from '../travel-passenger-detail/travel-passenger-detail.component';
import { TravelPassengerUpdateComponent } from '../travel-passenger-update/travel-passenger-update.component';
import { TravelPassengersComponent } from './travel-passengers.component';

type TravelPassengersDialogData = {
  travel?: PatientRequestTravel;
  passenger?: TravelPassenger;
  roles?: Role[];
  currentPassengers?: TravelPassenger[];
};

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('TravelPassengersComponent', () => {
  let component: TravelPassengersComponent;
  let fixture: ComponentFixture<TravelPassengersComponent>;

  let channelInstance: MockBroadcastChannel;
  let travelServiceMock: {
    getPassengers: ReturnType<typeof vi.fn>;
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

  const mockPassengers: TravelPassenger[] = [
    { id: 1, tariff: 200, tax: 50, discount: 10 } as unknown as TravelPassenger, // (250) - 10% = 225
    { id: 2, tariff: 100, tax: null, discount: null } as unknown as TravelPassenger, // (100) - 0% = 100
  ];

  const baseDialogData: TravelPassengersDialogData = {
    travel: { id: 55 } as unknown as PatientRequestTravel,
    roles: [
      { permissions: [{ name: 'passenger.create' }] },
      { permissions: [{ name: 'passenger.delete' }] },
    ] as unknown as Role[],
  };

  async function createComponent(
    dialogData: TravelPassengersDialogData | null = null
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
        imports: [TravelPassengersComponent],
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
      .overrideComponent(TravelPassengersComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(TravelPassengersComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    travelServiceMock = {
      getPassengers: vi.fn().mockReturnValue(of(mockPassengers)),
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

  it('deve criar o componente, abrir BroadcastChannel, carregar passageiros e calcular totais e rodapé', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(travelServiceMock.getPassengers).toHaveBeenCalledWith(55);
    expect(component['travelId']()).toBe(55);
    expect(component['roles']()).toEqual(baseDialogData.roles);
    expect(component['isLoading']()).toBe(false);
    expect(component['footerColumns']()).toEqual(component['displayedColumns']);
    expect(component['mappedPassengers']()).toEqual([
      { id: 1, tariff: 200, tax: 50, discount: 10, total: 225 },
      { id: 2, tariff: 100, tax: null, discount: null, total: 100 },
    ]);
    expect(component['dataSource'].data).toEqual([
      { id: 1, tariff: 200, tax: 50, discount: 10, total: 225 },
      { id: 2, tariff: 100, tax: null, discount: null, total: 100 },
    ]);
    expect(component['totalValue']()).toBe(325);
  });

  it('não deve chamar getPassengers quando travelId estiver ausente e deve retornar footerColumns vazio sem itens', async () => {
    travelServiceMock.getPassengers = vi.fn().mockReturnValue(of([]));
    await createComponent({});

    expect(travelServiceMock.getPassengers).not.toHaveBeenCalled();
    expect(component['travelId']()).toBeNull();
    expect(component['roles']()).toEqual([]);
    expect(component['isLoading']()).toBe(false);
    expect(component['footerColumns']()).toEqual([]);
    expect(component['totalValue']()).toBe(0);

    await createComponent(null);
    expect(travelServiceMock.getPassengers).not.toHaveBeenCalled();
    expect(component['isLoading']()).toBe(false);
  });

  it('deve tratar resposta nula e erro do backend ou fallback ao carregar passageiros', async () => {
    travelServiceMock.getPassengers.mockReturnValueOnce(
      of(null as unknown as TravelPassenger[])
    );
    await createComponent(baseDialogData);
    expect(component['passengersList']()).toEqual([]);
    expect(component['dataSource'].data).toEqual([]);
    expect(component['footerColumns']()).toEqual([]);

    travelServiceMock.getPassengers.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'Falha ao buscar passageiros.' } }))
    );
    await createComponent(baseDialogData);
    expect(component['passengersList']()).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Falha ao buscar passageiros.'
    );

    travelServiceMock.getPassengers.mockReturnValueOnce(throwError(() => new Error('Erro de rede')));
    await createComponent(baseDialogData);
    expect(component['passengersList']()).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Não foi possível carregar os passageiros da viagem.'
    );
  });

  it('deve recarregar passageiros ao receber "update" no BroadcastChannel, ignorar outros eventos e fechar no destroy', () => {
    const updatedList = [
      { id: 3, tariff: 400, tax: 0, discount: 50 } as unknown as TravelPassenger,
    ];
    travelServiceMock.getPassengers.mockReturnValueOnce(of(updatedList));

    channelInstance.onmessage?.({ data: 'outro' } as MessageEvent<string>);
    expect(travelServiceMock.getPassengers).toHaveBeenCalledTimes(1);

    channelInstance.onmessage?.({ data: 'update' } as MessageEvent<string>);
    fixture.detectChanges();
    expect(travelServiceMock.getPassengers).toHaveBeenCalledTimes(2);
    expect(travelServiceMock.getPassengers).toHaveBeenLastCalledWith(55);
    expect(component['totalValue']()).toBe(200);

    channelInstance.close.mockImplementationOnce(() => {
      throw new Error('Erro ao fechar canal');
    });
    expect(() => fixture.destroy()).not.toThrow();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('checkPermissions()', () => {
    it('deve retornar false quando permissão existir e true quando não existir', () => {
      expect(component['checkPermissions']('passenger.create')).toBe(false);
      expect(component['checkPermissions']('passenger.delete')).toBe(false);
      expect(component['checkPermissions']('passenger.update')).toBe(true);
    });
  });

  describe('Abertura de dialogs e sincronização após fechamento', () => {
    const targetPassenger = mockPassengers[0];

    it('deve abrir TravelPassengerCreateComponent com currentPassengers e atualizar + postar no canal ao fechar com truthy', () => {
      const afterClosed$ = new Subject<boolean>();
      dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });

      const refreshedList = [
        { id: 9, tariff: 150, tax: 30, discount: 0 } as unknown as TravelPassenger,
      ];
      travelServiceMock.getPassengers.mockReturnValueOnce(of(refreshedList));

      component['travelPassengerCreate']();

      expect(dialogMock.open).toHaveBeenCalledWith(TravelPassengerCreateComponent, {
        width: '800px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: {
          travel: baseDialogData.travel,
          currentPassengers: component['dataSource'].data,
        },
      });

      afterClosed$.next(false);
      expect(travelServiceMock.getPassengers).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();

      afterClosed$.next(true);
      afterClosed$.complete();
      fixture.detectChanges();

      expect(travelServiceMock.getPassengers).toHaveBeenCalledTimes(2);
      expect(component['totalValue']()).toBe(180);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
    });

    it('não deve atualizar passageiros nem postar no canal quando requiresRefresh=false mesmo com resultado truthy', () => {
      const afterClosed$ = new Subject<boolean>();
      dialogMock.open.mockReturnValueOnce({ afterClosed: () => afterClosed$.asObservable() });

      component['travelPassengerDetail'](targetPassenger);

      afterClosed$.next(true);
      afterClosed$.complete();

      expect(travelServiceMock.getPassengers).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir os dialogs de detalhe, atualização e exclusão com os respectivos parâmetros', () => {
      component['travelPassengerDetail'](targetPassenger);
      expect(dialogMock.open).toHaveBeenLastCalledWith(TravelPassengerDetailComponent, {
        width: '800px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { passenger: targetPassenger },
      });

      component['travelPassengerUpdate'](targetPassenger);
      expect(dialogMock.open).toHaveBeenLastCalledWith(TravelPassengerUpdateComponent, {
        width: '800px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { passenger: targetPassenger },
      });

      component['travelPassengerDelete'](targetPassenger);
      expect(dialogMock.open).toHaveBeenLastCalledWith(TravelPassengerDeleteComponent, {
        width: '400px',
        height: 'auto',
        disableClose: true,
        autoFocus: false,
        scrollStrategy: noopStrategyMock,
        data: { passenger: targetPassenger },
      });
    });
  });
});