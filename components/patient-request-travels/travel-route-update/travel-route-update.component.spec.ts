// src/app/tfd/components/patient-request-travels/travel-route-update/travel-route-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatDatepickerInputEvent } from '@angular/material/datepicker';
import moment, { Moment } from 'moment';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  TravelRouteUpdateComponent,
  TravelRouteUpdateDialogData,
} from './travel-route-update.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { CustomValidators } from '../../../../core/validators/custom.validator';
import { TravelRoute } from '../../../models/travel-route.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('TravelRouteUpdateComponent', () => {
  let component: TravelRouteUpdateComponent;
  let fixture: ComponentFixture<TravelRouteUpdateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let travelServiceMock: {
    updateRoute: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: TravelRouteUpdateDialogData = {
    route: {
      id: 24,
      flight: 'LA3120',
      airplane: 'A320',
      departure: '2026-12-10 08:00:00',
      arrival: '2026-12-10 11:15:00',
      origin: 'Cuiabá',
      destination: 'São Paulo',
      distance: 1580,
      class: 'Y',
      scales: 0,
      family: 'ECONOMY',
    } as unknown as TravelRoute,
  };

  async function createComponent(
    dialogData: TravelRouteUpdateDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [TravelRouteUpdateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestTravelService, useValue: travelServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(TravelRouteUpdateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(TravelRouteUpdateComponent);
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

    vi.spyOn(CustomValidators, 'dateValidator').mockReturnValue(() => null);

    travelServiceMock = {
      updateRoute: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel e preencher updateRouteForm com os dados da rota', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['updateRouteForm']).toBeDefined();
    expect(component['isSubmitting']()).toBe(false);

    const raw = component['updateRouteForm'].getRawValue();
    expect(raw.flight).toBe('LA3120');
    expect(raw.airplane).toBe('A320');
    expect(moment.isMoment(raw.departure)).toBe(true);
    expect(raw.departure.format('YYYY-MM-DD HH:mm:ss')).toBe('2026-12-10 08:00:00');
    expect(moment.isMoment(raw.arrival)).toBe(true);
    expect(raw.arrival.format('YYYY-MM-DD HH:mm:ss')).toBe('2026-12-10 11:15:00');
    expect(raw.origin).toBe('Cuiabá');
    expect(raw.destination).toBe('São Paulo');
    expect(raw.distance).toBe(1580);
    expect(raw.class).toBe('Y');
    expect(raw.scales).toBe(0);
    expect(raw.family).toBe('ECONOMY');
  });

  it('deve inicializar datas como null quando route ou datas estiverem ausentes', async () => {
    await createComponent(null);

    const raw = component['updateRouteForm'].getRawValue();
    expect(raw.departure).toBeNull();
    expect(raw.arrival).toBeNull();
    expect(raw.origin).toBeNull();
    expect(raw.destination).toBeNull();
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Datas de partida e chegada e filtro de caracteres', () => {
    it('deve atualizar departure e arrival quando o evento do datepicker tiver data válida', () => {
      const depDate = moment('2026-12-12 07:00:00');
      const arrDate = moment('2026-12-12 10:15:00');

      component['setDepartureDate']({
        value: depDate,
      } as MatDatepickerInputEvent<Moment | Date | null>);
      component['setArrivalDate']({
        value: arrDate,
      } as MatDatepickerInputEvent<Moment | Date | null>);

      const depCtrl = component['updateRouteForm'].get('departure');
      const arrCtrl = component['updateRouteForm'].get('arrival');

      expect(depCtrl?.value).toEqual(depDate);
      expect(depCtrl?.dirty).toBe(true);
      expect(arrCtrl?.value).toEqual(arrDate);
      expect(arrCtrl?.dirty).toBe(true);
    });

    it('deve ignorar valor nulo ou data inválida em setDepartureDate e setArrivalDate', async () => {
      await createComponent(null);

      component['setDepartureDate']({
        value: null,
      } as MatDatepickerInputEvent<Moment | Date | null>);
      component['setArrivalDate']({
        value: moment('data-invalida'),
      } as MatDatepickerInputEvent<Moment | Date | null>);

      expect(component['updateRouteForm'].get('departure')?.value).toBeNull();
      expect(component['updateRouteForm'].get('arrival')?.value).toBeNull();
    });

    it('deve permitir apenas números e barras em onlyNumbersAndSlashes', () => {
      const preventDefault = vi.fn();

      expect(
        component['onlyNumbersAndSlashes']({ key: '5', preventDefault } as unknown as KeyboardEvent)
      ).toBe(true);
      expect(
        component['onlyNumbersAndSlashes']({ key: '/', preventDefault } as unknown as KeyboardEvent)
      ).toBe(true);
      expect(preventDefault).not.toHaveBeenCalled();

      expect(
        component['onlyNumbersAndSlashes']({ key: 'z', preventDefault } as unknown as KeyboardEvent)
      ).toBe(false);
      expect(preventDefault).toHaveBeenCalledTimes(1);
    });
  });

  describe('Atualização da Rota (onSubmit)', () => {
    it('não deve chamar updateRoute quando formulário for inválido ou routeId estiver ausente', async () => {
      component['updateRouteForm'].patchValue({ origin: null, destination: null });
      component['onSubmit']();
      expect(travelServiceMock.updateRoute).not.toHaveBeenCalled();
      expect(component['updateRouteForm'].get('origin')?.touched).toBe(true);
      expect(component['updateRouteForm'].get('destination')?.touched).toBe(true);

      await createComponent(null);
      component['updateRouteForm'].patchValue({
        origin: 'Cuiabá',
        destination: 'São Paulo',
      });

      component['onSubmit']();
      expect(travelServiceMock.updateRoute).not.toHaveBeenCalled();
    });

    it('deve desabilitar formulário durante submissão, formatar datas Moment e concluir no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      travelServiceMock.updateRoute.mockReturnValue(pending$.asObservable());

      const dep = moment('2026-12-11 06:20:00');
      const arr = moment('2026-12-11 09:40:00');

      component['updateRouteForm'].patchValue({
        flight: 'AD4010',
        airplane: 'E195',
        departure: dep,
        arrival: arr,
        origin: 'Cuiabá',
        destination: 'Campinas',
        distance: 1490,
        class: 'E',
        scales: 1,
        family: 'FLEX',
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['updateRouteForm'].disabled).toBe(true);
      expect(travelServiceMock.updateRoute).toHaveBeenCalledWith(24, {
        flight: 'AD4010',
        airplane: 'E195',
        departure: dep.format('YYYY-MM-DD HH:mm:ss'),
        arrival: arr.format('YYYY-MM-DD HH:mm:ss'),
        origin: 'Cuiabá',
        destination: 'Campinas',
        distance: 1490,
        class: 'E',
        scales: 1,
        family: 'FLEX',
      });

      pending$.next({ message: 'Rota atualizada!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Rota atualizada!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
      expect(component['updateRouteForm'].enabled).toBe(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      travelServiceMock.updateRoute.mockReturnValue(of({} as ApiResponse));

      component['updateRouteForm'].patchValue({
        origin: 'Cuiabá',
        destination: 'Brasília',
        departure: '2026-12-11 08:00:00',
        arrival: '2026-12-11 10:00:00',
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Rota atualizada com sucesso!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      travelServiceMock.updateRoute.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Horário de chegada inválido.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Horário de chegada inválido.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      travelServiceMock.updateRoute.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao processar a atualização da rota.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});