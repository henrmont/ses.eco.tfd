// src/app/tfd/components/patient-request-travels/travel-route-create/travel-route-create.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatDatepickerInputEvent } from '@angular/material/datepicker';
import moment, { Moment } from 'moment';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  TravelRouteCreateComponent,
  TravelRouteCreateDialogData,
} from './travel-route-create.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { CustomValidators } from '../../../../core/validators/custom.validator';
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('TravelRouteCreateComponent', () => {
  let component: TravelRouteCreateComponent;
  let fixture: ComponentFixture<TravelRouteCreateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let travelServiceMock: {
    createRoute: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: TravelRouteCreateDialogData = {
    travel: {
      id: 33,
    } as unknown as PatientRequestTravel,
  };

  async function createComponent(
    dialogData: TravelRouteCreateDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [TravelRouteCreateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientRequestTravelService, useValue: travelServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(TravelRouteCreateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(TravelRouteCreateComponent);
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
      createRoute: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel e inicializar createRouteForm', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['createRouteForm']).toBeDefined();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['createRouteForm'].getRawValue()).toEqual({
      flight: null,
      airplane: null,
      departure: null,
      arrival: null,
      origin: null,
      destination: null,
      distance: null,
      class: null,
      scales: null,
      family: null,
    });
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Datas de partida e chegada e filtro de caracteres', () => {
    it('deve atualizar departure e arrival quando o evento do datepicker tiver data válida', () => {
      const depDate = moment('2026-12-10 08:30:00');
      const arrDate = moment('2026-12-10 11:45:00');

      component['setDepartureDate']({
        value: depDate,
      } as MatDatepickerInputEvent<Moment | Date | null>);
      component['setArrivalDate']({
        value: arrDate,
      } as MatDatepickerInputEvent<Moment | Date | null>);

      const depCtrl = component['createRouteForm'].get('departure');
      const arrCtrl = component['createRouteForm'].get('arrival');

      expect(depCtrl?.value).toEqual(depDate);
      expect(depCtrl?.dirty).toBe(true);
      expect(arrCtrl?.value).toEqual(arrDate);
      expect(arrCtrl?.dirty).toBe(true);
    });

    it('deve ignorar valor nulo ou data inválida em setDepartureDate e setArrivalDate', () => {
      component['setDepartureDate']({
        value: null,
      } as MatDatepickerInputEvent<Moment | Date | null>);
      component['setArrivalDate']({
        value: moment('data-invalida'),
      } as MatDatepickerInputEvent<Moment | Date | null>);

      expect(component['createRouteForm'].get('departure')?.value).toBeNull();
      expect(component['createRouteForm'].get('arrival')?.value).toBeNull();
    });

    it('deve permitir apenas números e barras em onlyNumbersAndSlashes', () => {
      const preventDefault = vi.fn();

      expect(
        component['onlyNumbersAndSlashes']({ key: '3', preventDefault } as unknown as KeyboardEvent)
      ).toBe(true);
      expect(
        component['onlyNumbersAndSlashes']({ key: '/', preventDefault } as unknown as KeyboardEvent)
      ).toBe(true);
      expect(preventDefault).not.toHaveBeenCalled();

      expect(
        component['onlyNumbersAndSlashes']({ key: 'a', preventDefault } as unknown as KeyboardEvent)
      ).toBe(false);
      expect(preventDefault).toHaveBeenCalledTimes(1);
    });
  });

  describe('Criação da Rota (onSubmit)', () => {
    it('não deve chamar createRoute quando formulário for inválido ou travelId estiver ausente', async () => {
      component['onSubmit']();
      expect(travelServiceMock.createRoute).not.toHaveBeenCalled();
      expect(component['createRouteForm'].get('origin')?.touched).toBe(true);
      expect(component['createRouteForm'].get('destination')?.touched).toBe(true);

      await createComponent(null);
      component['createRouteForm'].patchValue({
        origin: 'Cuiabá',
        destination: 'São Paulo',
      });

      component['onSubmit']();
      expect(travelServiceMock.createRoute).not.toHaveBeenCalled();
    });

    it('deve desabilitar formulário durante submissão, formatar datas Moment e concluir no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      travelServiceMock.createRoute.mockReturnValue(pending$.asObservable());

      const dep = moment('2026-12-10 09:15:00');
      const arr = moment('2026-12-10 12:30:00');

      component['createRouteForm'].patchValue({
        flight: 'LA3120',
        airplane: 'A320',
        departure: dep,
        arrival: arr,
        origin: 'Cuiabá',
        destination: 'São Paulo',
        distance: 1580,
        class: 'Y',
        scales: 1,
        family: 'ECONOMY',
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['createRouteForm'].disabled).toBe(true);
      expect(travelServiceMock.createRoute).toHaveBeenCalledWith(33, {
        flight: 'LA3120',
        airplane: 'A320',
        departure: dep.format('YYYY-MM-DD HH:mm:ss'),
        arrival: arr.format('YYYY-MM-DD HH:mm:ss'),
        origin: 'Cuiabá',
        destination: 'São Paulo',
        distance: 1580,
        class: 'Y',
        scales: 1,
        family: 'ECONOMY',
      });

      pending$.next({ message: 'Rota cadastrada!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Rota cadastrada!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
      expect(component['createRouteForm'].enabled).toBe(true);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      travelServiceMock.createRoute.mockReturnValue(of({} as ApiResponse));

      component['createRouteForm'].patchValue({
        origin: 'Cuiabá',
        destination: 'Brasília',
        departure: '2026-12-10 08:00:00',
        arrival: '2026-12-10 10:00:00',
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Rota criada com sucesso!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      component['createRouteForm'].patchValue({
        origin: 'Cuiabá',
        destination: 'São Paulo',
      });

      travelServiceMock.createRoute.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Voo não encontrado.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Voo não encontrado.');
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      travelServiceMock.createRoute.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao processar a criação da rota.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});