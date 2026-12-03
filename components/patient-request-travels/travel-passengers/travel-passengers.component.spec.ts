// src/app/tfd/components/patient-request-travels/travel-passengers/travel-passengers.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  TravelPassengersComponent,
  TravelPassengersDialogData,
} from './travel-passengers.component';
import { Role } from '../../../../core/models/role.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';
import { TravelPassenger } from '../../../models/travel-passenger.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';
import { TravelPassengerCreateComponent } from '../travel-passenger-create/travel-passenger-create.component';
import { TravelPassengerDeleteComponent } from '../travel-passenger-delete/travel-passenger-delete.component';
import { TravelPassengerDetailComponent } from '../travel-passenger-detail/travel-passenger-detail.component';
import { TravelPassengerUpdateComponent } from '../travel-passenger-update/travel-passenger-update.component';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
}

describe('TravelPassengersComponent', () => {
  let component: TravelPassengersComponent;
  let fixture: ComponentFixture<TravelPassengersComponent>;
  let dialogOpenSpy: ReturnType<typeof vi.spyOn>;

  let broadcastChannelMock: MockBroadcastChannel;
  let travelServiceMock: {
    getPassengers: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };

  const samplePassengers: TravelPassenger[] = [
    {
      id: 1,
      tariff: 200,
      tax: 50,
      discount: 10, // (200 + 50) * 0.9 = 225
    } as unknown as TravelPassenger,
    {
      id: 2,
      tariff: 100,
      tax: 0,
      discount: 0, // 100
    } as unknown as TravelPassenger,
  ];

  const baseDialogData: TravelPassengersDialogData = {
    travel: {
      id: 33,
    } as unknown as PatientRequestTravel,
    roles: [
      {
        permissions: [{ name: 'passengers.create' }],
      } as unknown as Role,
    ],
  };

  async function createComponent(
    dialogData: TravelPassengersDialogData | null = baseDialogData,
    options?: {
      passengers?: TravelPassenger[];
      dialogAfterClosedValue?: unknown;
    }
  ): Promise<void> {
    if (options?.passengers !== undefined) {
      travelServiceMock.getPassengers.mockReturnValue(of(options.passengers));
    }

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [TravelPassengersComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestTravelService, useValue: travelServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(TravelPassengersComponent, {
        set: { template: '' },
      })
      .compileComponents();

    const afterClosedValue = options?.dialogAfterClosedValue ?? undefined;
    dialogOpenSpy = vi.spyOn(MatDialog.prototype, 'open').mockReturnValue({
      afterClosed: () => of(afterClosedValue),
    } as unknown as MatDialogRef<unknown>);

    fixture = TestBed.createComponent(TravelPassengersComponent);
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
      getPassengers: vi.fn(() => of(samplePassengers)),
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

  it('deve criar o componente, abrir BroadcastChannel, carregar passageiros e calcular totais', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(travelServiceMock.getPassengers).toHaveBeenCalledTimes(1);
    expect(travelServiceMock.getPassengers).toHaveBeenCalledWith(33);
    expect(component['isLoading']()).toBe(false);
    expect(component['travelId']()).toBe(33);

    expect(component['mappedPassengers']()).toEqual([
      expect.objectContaining({ id: 1, total: 225 }),
      expect.objectContaining({ id: 2, total: 100 }),
    ]);
    expect(component['totalValue']()).toBe(325);
    expect(component['footerColumns']()).toEqual(component['displayedColumns']);
    expect(component['dataSource'].data).toEqual(component['mappedPassengers']());
  });

  it('deve tratar valores numéricos ausentes ou inválidos nos cálculos e footerColumns vazio sem passageiros', async () => {
    await createComponent(baseDialogData, { passengers: [] });
    expect(component['mappedPassengers']()).toEqual([]);
    expect(component['totalValue']()).toBe(0);
    expect(component['footerColumns']()).toEqual([]);

    await createComponent(baseDialogData, {
      passengers: [
        {
          id: 9,
          tariff: undefined,
          tax: null,
          discount: 'abc',
        } as unknown as TravelPassenger,
      ],
    });
    expect(component['mappedPassengers']()).toEqual([
      expect.objectContaining({ id: 9, total: 0 }),
    ]);
    expect(component['totalValue']()).toBe(0);
    expect(component['footerColumns']()).toEqual(component['displayedColumns']);
  });

  it('deve definir isLoading como false e não chamar getPassengers quando travelId estiver ausente', async () => {
    travelServiceMock.getPassengers.mockClear();

    await createComponent(null);

    expect(travelServiceMock.getPassengers).not.toHaveBeenCalled();
    expect(component['isLoading']()).toBe(false);
    expect(component['travelId']()).toBeNull();
    expect(component['passengersList']()).toEqual([]);
  });

  it('deve gerenciar isLoading durante carregamento assíncrono de passageiros', async () => {
    const pending$ = new Subject<TravelPassenger[]>();
    travelServiceMock.getPassengers.mockReturnValue(pending$.asObservable());

    await createComponent(baseDialogData);
    expect(component['isLoading']()).toBe(true);

    pending$.next(samplePassengers);
    pending$.complete();
    fixture.detectChanges();

    expect(component['isLoading']()).toBe(false);
    expect(component['passengersList']()).toEqual(samplePassengers);
  });

  it('deve limpar passengersList e exibir mensagem de erro ou fallback ao falhar getPassengers', async () => {
    travelServiceMock.getPassengers.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'Falha ao buscar passageiros.' } }))
    );

    await createComponent(baseDialogData);
    expect(component['passengersList']()).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Falha ao buscar passageiros.');

    travelServiceMock.getPassengers.mockReturnValueOnce(
      throwError(() => new Error('Erro de rede'))
    );

    await createComponent(baseDialogData);
    expect(component['passengersList']()).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Não foi possível carregar os passageiros da viagem.'
    );
  });

  it('deve atualizar passageiros ao receber "update" no BroadcastChannel e fechar canal ao destruir', () => {
    travelServiceMock.getPassengers.mockClear();
    travelServiceMock.getPassengers.mockReturnValue(of(samplePassengers));

    broadcastChannelMock.onmessage?.({ data: 'ignorar' } as MessageEvent<string>);
    expect(travelServiceMock.getPassengers).not.toHaveBeenCalled();

    broadcastChannelMock.onmessage?.({ data: 'update' } as MessageEvent<string>);
    expect(travelServiceMock.getPassengers).toHaveBeenCalledTimes(1);
    expect(travelServiceMock.getPassengers).toHaveBeenCalledWith(33);

    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('checkPermissions', () => {
    it('deve retornar false quando a permissão existir e true quando não existir ou roles estiver vazio', async () => {
      expect(component['checkPermissions']('passengers.create')).toBe(false);
      expect(component['checkPermissions']('passengers.delete')).toBe(true);

      await createComponent({
        travel: { id: 33 } as unknown as PatientRequestTravel,
      });
      expect(component['checkPermissions']('passengers.create')).toBe(true);
    });
  });

  describe('Abertura de dialogs de passageiros', () => {
    it('deve abrir TravelPassengerCreateComponent com currentPassengers e atualizar quando retornar truthy', async () => {
      await createComponent(baseDialogData, {
        passengers: samplePassengers,
        dialogAfterClosedValue: true,
      });
      travelServiceMock.getPassengers.mockClear();

      component['travelPassengerCreate']();

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        TravelPassengerCreateComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          scrollStrategy: expect.anything(),
          data: {
            travel: baseDialogData.travel,
            currentPassengers: component['dataSource'].data,
          },
        })
      );
      expect(travelServiceMock.getPassengers).toHaveBeenCalledWith(33);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('não deve atualizar ou notificar canal quando dialog fechar sem resultado truthy', async () => {
      await createComponent(baseDialogData, {
        passengers: samplePassengers,
        dialogAfterClosedValue: undefined,
      });
      travelServiceMock.getPassengers.mockClear();

      component['travelPassengerUpdate'](samplePassengers[0]);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        TravelPassengerUpdateComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          data: { passenger: samplePassengers[0] },
        })
      );
      expect(travelServiceMock.getPassengers).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir dialogs de detalhe, atualização e remoção com parâmetros corretos', async () => {
      await createComponent(baseDialogData, {
        passengers: samplePassengers,
        dialogAfterClosedValue: true,
      });
      travelServiceMock.getPassengers.mockClear();

      component['travelPassengerDetail'](samplePassengers[0]);
      expect(dialogOpenSpy).toHaveBeenLastCalledWith(
        TravelPassengerDetailComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          data: { passenger: samplePassengers[0] },
        })
      );
      expect(travelServiceMock.getPassengers).not.toHaveBeenCalled();

      component['travelPassengerUpdate'](samplePassengers[0]);
      expect(dialogOpenSpy).toHaveBeenLastCalledWith(
        TravelPassengerUpdateComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          data: { passenger: samplePassengers[0] },
        })
      );
      expect(travelServiceMock.getPassengers).toHaveBeenCalledTimes(1);

      component['travelPassengerDelete'](samplePassengers[1]);
      expect(dialogOpenSpy).toHaveBeenLastCalledWith(
        TravelPassengerDeleteComponent,
        expect.objectContaining({
          width: '400px',
          height: 'auto',
          data: { passenger: samplePassengers[1] },
        })
      );
      expect(travelServiceMock.getPassengers).toHaveBeenCalledTimes(2);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });
  });
});