// src/app/tfd/components/patient-request-travels/travel-route-create/travel-route-create.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import moment from 'moment';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';
import { TravelRouteCreateComponent } from './travel-route-create.component';

interface TravelRouteCreateDialogData {
  travel?: PatientRequestTravel;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('TravelRouteCreateComponent', () => {
  let component: TravelRouteCreateComponent;
  let fixture: ComponentFixture<TravelRouteCreateComponent>;

  let channelInstance: MockBroadcastChannel;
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
    travel: { id: 77 } as unknown as PatientRequestTravel,
  };

  async function createComponent(
    dialogData: TravelRouteCreateDialogData | null,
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
        imports: [TravelRouteCreateComponent],
        providers: [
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

    if (!options?.skipInitialDetectChanges) {
      fixture.detectChanges();
    }
  }

  beforeEach(async () => {
    travelServiceMock = {
      createRoute: vi.fn(),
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

  it('deve criar o componente, abrir BroadcastChannel e inicializar createRouteForm inválido sem campos obrigatórios', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['createRouteForm']).toBeDefined();
    expect(component['createRouteForm'].invalid).toBe(true);
  });

  it('deve ignorar execução do effect quando createRouteForm ainda não estiver inicializado', async () => {
    await createComponent(baseDialogData, { skipInitialDetectChanges: true });

    expect(component['createRouteForm']).toBeUndefined();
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

    it('deve manter as datas de saída e chegada opcionais', () => {
      const depCtrl = component['createRouteForm'].get('departure')!;
      const arrCtrl = component['createRouteForm'].get('arrival')!;

      expect(depCtrl.value).toBeNull();
      expect(arrCtrl.value).toBeNull();
      expect(depCtrl.hasError('required')).toBe(false);
      expect(arrCtrl.hasError('required')).toBe(false);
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

      const control = component['createRouteForm'].get('origin')!;
      control.setValue('Cuiabá');
      expect(component['getErrorMessage'](control, 'origin')).toBeNull();
    });

    it('deve exibir as mensagens de origem e destino obrigatórios', () => {
      const form = component['createRouteForm'];

      expect(component['getErrorMessage'](form.get('origin'), 'origin')).toBe(
        'A cidade de origem é obrigatória.'
      );
      expect(component['getErrorMessage'](form.get('destination'), 'destination')).toBe(
        'A cidade de destino é obrigatória.'
      );
    });

    it('deve exibir a mensagem de distância negativa', () => {
      const control = component['createRouteForm'].get('distance')!;
      control.setValue(-5);

      expect(component['getErrorMessage'](control, 'distance')).toBe(
        'A distância não pode ser negativa.'
      );
    });

    it('deve priorizar data de saída inválida digitada sobre data mínima', () => {
      const control = component['createRouteForm'].get('departure')!;
      control.setErrors({
        matDatepickerMin: { min: component['minRouteDate'] },
        matDatepickerParse: { text: '99/99/9999' },
      });

      expect(component['getErrorMessage'](control, 'departure')).toBe(
        'Digite uma data de saída válida (DD/MM/AAAA).'
      );
    });

    it('deve exibir a mensagem de data mínima na chegada', () => {
      const control = component['createRouteForm'].get('arrival')!;
      control.setErrors({ matDatepickerMin: { min: component['minRouteDate'] } });

      expect(component['getErrorMessage'](control, 'arrival')).toBe(
        'A data de chegada deve ser a partir de 01/01/1900.'
      );
    });

    it('deve retornar null para erro sem mensagem mapeada ou campo sem mensagens', () => {
      const control = component['createRouteForm'].get('flight')!;
      control.setErrors({ erroDesconhecido: true });

      expect(component['getErrorMessage'](control, 'flight')).toBeNull();
      expect(
        component['getErrorMessage'](component['createRouteForm'].get('origin'), 'campo_inexistente')
      ).toBeNull();
    });
  });

  describe('onSubmit()', () => {
    it('não deve submeter e deve marcar controles como touched quando formulário for inválido ou travel.id faltar', async () => {
      const markAllAsTouchedSpy = vi.spyOn(
        component['createRouteForm'],
        'markAllAsTouched'
      );

      component['onSubmit']();
      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(travelServiceMock.createRoute).not.toHaveBeenCalled();

      await createComponent({});
      component['createRouteForm'].patchValue({
        origin: 'Cuiabá',
        destination: 'São Paulo',
      });

      component['onSubmit']();
      expect(travelServiceMock.createRoute).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve formatar datas Moment, normalizar campos de texto, desabilitar form no envio e notificar no sucesso', () => {
      const departureMoment = moment('2026-12-15 08:30:00', 'YYYY-MM-DD HH:mm:ss');
      const arrivalMoment = moment('2026-12-15 11:15:00', 'YYYY-MM-DD HH:mm:ss');

      component['createRouteForm'].setValue({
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
      travelServiceMock.createRoute.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['createRouteForm'].disabled).toBe(true);
      expect(travelServiceMock.createRoute).toHaveBeenCalledWith(77, {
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

      response$.next({ message: 'Rota cadastrada pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['createRouteForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Rota cadastrada pela API!'
      );
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve converter strings vazias/em branco opcionais para null, manter datas não-Moment e usar mensagem padrão de sucesso', () => {
      component['createRouteForm'].setValue({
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
      travelServiceMock.createRoute.mockReturnValueOnce(of({} as ApiResponse));

      component['onSubmit']();

      expect(travelServiceMock.createRoute).toHaveBeenCalledWith(77, {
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
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Rota criada com sucesso!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e reabilitar formulário em caso de falha', () => {
      component['createRouteForm'].patchValue({
        origin: 'Cuiabá',
        destination: 'São Paulo',
      });

      travelServiceMock.createRoute
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Conflito de horário na rota.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Conflito de horário na rota.'
      );
      expect(component['isSubmitting']()).toBe(false);
      expect(component['createRouteForm'].enabled).toBe(true);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao processar a criação da rota.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});