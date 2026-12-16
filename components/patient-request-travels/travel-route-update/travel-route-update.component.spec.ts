// src/app/tfd/components/patient-request-travels/travel-route-update/travel-route-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import moment from 'moment';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { TravelRoute } from '../../../models/travel-route.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';
import { TravelRouteUpdateComponent } from './travel-route-update.component';

interface TravelRouteUpdateDialogData {
  route?: TravelRoute;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('TravelRouteUpdateComponent', () => {
  let component: TravelRouteUpdateComponent;
  let fixture: ComponentFixture<TravelRouteUpdateComponent>;

  let channelInstance: MockBroadcastChannel;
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
      id: 88,
      flight: 'LA3410',
      airplane: 'A320',
      departure: '2026-12-15 08:30:00',
      arrival: '2026-12-15 11:15:00',
      origin: 'Cuiabá',
      destination: 'Brasília',
      distance: 1130,
      class: 'Econômica',
      scales: 'Direto',
      family: 'A320neo',
    } as unknown as TravelRoute,
  };

  async function createComponent(
    dialogData: TravelRouteUpdateDialogData | null,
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
        imports: [TravelRouteUpdateComponent],
        providers: [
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

    if (!options?.skipInitialDetectChanges) {
      fixture.detectChanges();
    }
  }

  beforeEach(async () => {
    travelServiceMock = {
      updateRoute: vi.fn(),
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

  it('deve criar o componente, abrir BroadcastChannel e inicializar updateRouteForm com dados da rota', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['updateRouteForm']).toBeDefined();
    expect(component['updateRouteForm'].valid).toBe(true);
    expect(component['updateRouteForm'].get('origin')?.value).toBe('Cuiabá');
    expect(component['updateRouteForm'].get('destination')?.value).toBe('Brasília');
    expect(moment.isMoment(component['updateRouteForm'].get('departure')?.value)).toBe(true);
    expect(moment.isMoment(component['updateRouteForm'].get('arrival')?.value)).toBe(true);
  });

  it('deve inicializar controles com null quando route não tiver dados ou datas', async () => {
    await createComponent({ route: { id: 90 } as unknown as TravelRoute });

    expect(component['updateRouteForm'].get('flight')?.value).toBeNull();
    expect(component['updateRouteForm'].get('departure')?.value).toBeNull();
    expect(component['updateRouteForm'].get('arrival')?.value).toBeNull();
    expect(component['updateRouteForm'].get('origin')?.value).toBeNull();
    expect(component['updateRouteForm'].get('destination')?.value).toBeNull();
    expect(component['updateRouteForm'].get('distance')?.value).toBeNull();
    expect(component['updateRouteForm'].invalid).toBe(true);
  });

  it('deve ignorar execução do effect quando updateRouteForm ainda não estiver inicializado', async () => {
    await createComponent(baseDialogData, { skipInitialDetectChanges: true });

    expect(component['updateRouteForm']).toBeUndefined();
    expect(() => component['isSubmitting'].set(true)).not.toThrow();
  });

  it('deve fechar o BroadcastChannel ao destruir o componente e ignorar falha caso close lance erro', () => {
    channelInstance.close.mockImplementationOnce(() => {
      throw new Error('Erro ao fechar canal');
    });

    expect(() => fixture.destroy()).not.toThrow();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('Datas da rota e onlyNumbersAndSlashes()', () => {
    it('deve definir a data mínima da rota como 01/01/1900', () => {
      expect(component['minRouteDate'].format('YYYY-MM-DD')).toBe('1900-01-01');
    });

    it('deve carregar as datas existentes preservando o horário gravado', () => {
      const depCtrl = component['updateRouteForm'].get('departure')!;
      const arrCtrl = component['updateRouteForm'].get('arrival')!;

      expect(depCtrl.value.format('YYYY-MM-DD HH:mm:ss')).toBe('2026-12-15 08:30:00');
      expect(arrCtrl.value.format('YYYY-MM-DD HH:mm:ss')).toBe('2026-12-15 11:15:00');
      expect(depCtrl.errors).toBeNull();
      expect(arrCtrl.errors).toBeNull();
    });

    it('deve manter as datas de saída e chegada opcionais', () => {
      const depCtrl = component['updateRouteForm'].get('departure')!;
      const arrCtrl = component['updateRouteForm'].get('arrival')!;

      depCtrl.setValue(null);
      arrCtrl.setValue(null);

      expect(depCtrl.hasError('required')).toBe(false);
      expect(arrCtrl.hasError('required')).toBe(false);
      expect(component['updateRouteForm'].valid).toBe(true);
    });

    it('deve permitir apenas números e barras em onlyNumbersAndSlashes() e bloquear outros caracteres', () => {
      const preventDefaultMock = vi.fn();
      const validNumEvent = { key: '5', preventDefault: preventDefaultMock } as unknown as KeyboardEvent;
      const validSlashEvent = { key: '/', preventDefault: preventDefaultMock } as unknown as KeyboardEvent;
      const invalidLetterEvent = { key: 'a', preventDefault: preventDefaultMock } as unknown as KeyboardEvent;

      expect(component['onlyNumbersAndSlashes'](validNumEvent)).toBe(true);
      expect(component['onlyNumbersAndSlashes'](validSlashEvent)).toBe(true);
      expect(preventDefaultMock).not.toHaveBeenCalled();

      expect(component['onlyNumbersAndSlashes'](invalidLetterEvent)).toBe(false);
      expect(preventDefaultMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('Mensagens de erro (getErrorMessage)', () => {
    it('deve retornar null quando o controle não existir ou não tiver erros', () => {
      expect(component['getErrorMessage'](null, 'origin')).toBeNull();
      expect(
        component['getErrorMessage'](component['updateRouteForm'].get('origin'), 'origin')
      ).toBeNull();
    });

    it('deve exibir as mensagens de origem e destino obrigatórios', () => {
      const form = component['updateRouteForm'];
      form.get('origin')!.setValue(null);
      form.get('destination')!.setValue(null);

      expect(component['getErrorMessage'](form.get('origin'), 'origin')).toBe(
        'A cidade de origem é obrigatória.'
      );
      expect(component['getErrorMessage'](form.get('destination'), 'destination')).toBe(
        'A cidade de destino é obrigatória.'
      );
    });

    it('deve exibir a mensagem de distância negativa', () => {
      const control = component['updateRouteForm'].get('distance')!;
      control.setValue(-5);

      expect(component['getErrorMessage'](control, 'distance')).toBe(
        'A distância não pode ser negativa.'
      );
    });

    it('deve priorizar data de saída inválida digitada sobre data mínima', () => {
      const control = component['updateRouteForm'].get('departure')!;
      control.setErrors({
        matDatepickerMin: { min: component['minRouteDate'] },
        matDatepickerParse: { text: '99/99/9999' },
      });

      expect(component['getErrorMessage'](control, 'departure')).toBe(
        'Digite uma data de saída válida (DD/MM/AAAA).'
      );
    });

    it('deve exibir a mensagem de data mínima na chegada', () => {
      const control = component['updateRouteForm'].get('arrival')!;
      control.setErrors({ matDatepickerMin: { min: component['minRouteDate'] } });

      expect(component['getErrorMessage'](control, 'arrival')).toBe(
        'A data de chegada deve ser a partir de 01/01/1900.'
      );
    });

    it('deve retornar null para erro sem mensagem mapeada ou campo sem mensagens', () => {
      const control = component['updateRouteForm'].get('flight')!;
      control.setErrors({ erroDesconhecido: true });

      expect(component['getErrorMessage'](control, 'flight')).toBeNull();
      expect(
        component['getErrorMessage'](component['updateRouteForm'].get('origin'), 'campo_inexistente')
      ).toBeNull();
    });
  });

  describe('onSubmit()', () => {
    it('deve exibir mensagem quando route.id estiver ausente', async () => {
      await createComponent({});

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da rota não encontrado.'
      );
      expect(travelServiceMock.updateRoute).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('não deve submeter e deve marcar controles como touched quando formulário for inválido', () => {
      const markAllAsTouchedSpy = vi.spyOn(
        component['updateRouteForm'],
        'markAllAsTouched'
      );
      component['updateRouteForm'].patchValue({ origin: null });

      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(travelServiceMock.updateRoute).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve formatar datas Moment, normalizar campos de texto, desabilitar form no envio e notificar no sucesso', () => {
      const departureMoment = moment('2026-12-15 08:30:00', 'YYYY-MM-DD HH:mm:ss');
      const arrivalMoment = moment('2026-12-15 11:15:00', 'YYYY-MM-DD HH:mm:ss');

      component['updateRouteForm'].setValue({
        flight: '  LA3410  ',
        airplane: '  A320  ',
        departure: departureMoment,
        arrival: arrivalMoment,
        origin: '  Cuiabá  ',
        destination: '  Brasília  ',
        distance: 1130,
        class: '  Econômica  ',
        scales: '  1 escala  ',
        family: '  A320neo  ',
      });

      const response$ = new Subject<ApiResponse>();
      travelServiceMock.updateRoute.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['updateRouteForm'].disabled).toBe(true);
      expect(travelServiceMock.updateRoute).toHaveBeenCalledWith(88, {
        flight: 'LA3410',
        airplane: 'A320',
        departure: '2026-12-15 08:30:00',
        arrival: '2026-12-15 11:15:00',
        origin: 'Cuiabá',
        destination: 'Brasília',
        distance: 1130,
        class: 'Econômica',
        scales: '1 escala',
        family: 'A320neo',
      });

      response$.next({ message: 'Rota atualizada pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['updateRouteForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Rota atualizada pela API!'
      );
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve converter strings vazias/em branco opcionais para null, manter datas não-Moment e usar mensagem padrão de sucesso', () => {
      component['updateRouteForm'].setValue({
        flight: '   ',
        airplane: '',
        departure: '2026-12-16 09:00:00',
        arrival: null,
        origin: '  Cuiabá  ',
        destination: '  Campo Grande  ',
        distance: 0,
        class: '   ',
        scales: '',
        family: '   ',
      });
      travelServiceMock.updateRoute.mockReturnValueOnce(of({} as ApiResponse));

      component['onSubmit']();

      expect(travelServiceMock.updateRoute).toHaveBeenCalledWith(88, {
        flight: null,
        airplane: null,
        departure: '2026-12-16 09:00:00',
        arrival: null,
        origin: 'Cuiabá',
        destination: 'Campo Grande',
        distance: 0,
        class: null,
        scales: null,
        family: null,
      });
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Rota atualizada com sucesso!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e reabilitar formulário em caso de falha', () => {
      travelServiceMock.updateRoute
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Falha ao atualizar rota.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Falha ao atualizar rota.'
      );
      expect(component['isSubmitting']()).toBe(false);
      expect(component['updateRouteForm'].enabled).toBe(true);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao processar a atualização da rota.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});