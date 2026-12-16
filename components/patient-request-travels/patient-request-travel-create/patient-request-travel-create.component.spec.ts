// src/app/tfd/components/patient-request-travels/patient-request-travel-create/patient-request-travel-create.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSelectChange } from '@angular/material/select';
import { Subject, of, throwError } from 'rxjs';
import moment from 'moment';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';
import { PatientRequestTravelCreateComponent } from './patient-request-travel-create.component';

interface PatientRequestTravelCreateDialogData {
  patient_request?: PatientRequest;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestTravelCreateComponent', () => {
  let component: PatientRequestTravelCreateComponent;
  let fixture: ComponentFixture<PatientRequestTravelCreateComponent>;

  let channelInstance: MockBroadcastChannel;
  let travelServiceMock: {
    createTravel: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientRequestTravelCreateDialogData = {
    patient_request: {
      id: 120,
      consultation_date: '2026-12-20',
    } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestTravelCreateDialogData | null,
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
        imports: [PatientRequestTravelCreateComponent],
        providers: [
          { provide: PatientRequestTravelService, useValue: travelServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestTravelCreateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestTravelCreateComponent);
    component = fixture.componentInstance;

    if (!options?.skipInitialDetectChanges) {
      fixture.detectChanges();
    }
  }

  beforeEach(async () => {
    travelServiceMock = {
      createTravel: vi.fn(),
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

  it('deve criar o componente, inicializar o formulário com datas desabilitadas e abrir o BroadcastChannel', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['disableDepartureDate']()).toBe(true);
    expect(component['disableReturnDate']()).toBe(true);
    expect(component['createTravelForm']).toBeDefined();
    expect(component['createTravelForm'].get('departure_date')?.disabled).toBe(true);
    expect(component['createTravelForm'].get('return_date')?.disabled).toBe(true);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente e ignorar erro caso já esteja encerrado', () => {
    channelInstance.close.mockImplementationOnce(() => {
      throw new Error('Canal já encerrado');
    });

    expect(() => fixture.destroy()).not.toThrow();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  describe('Seleção de tipo de viagem e controle de datas', () => {
    it('deve habilitar apenas departure_date quando tipo for "Ida"', () => {
      component['onSelection']({ value: 'Ida' } as MatSelectChange);
      fixture.detectChanges();

      expect(component['disableDepartureDate']()).toBe(false);
      expect(component['disableReturnDate']()).toBe(true);
      expect(component['createTravelForm'].get('departure_date')?.enabled).toBe(true);
      expect(component['createTravelForm'].get('return_date')?.disabled).toBe(true);
    });

    it('deve habilitar apenas return_date quando tipo for "Volta"', () => {
      component['onSelection']({ value: 'Volta' } as MatSelectChange);
      fixture.detectChanges();

      expect(component['disableDepartureDate']()).toBe(true);
      expect(component['disableReturnDate']()).toBe(false);
      expect(component['createTravelForm'].get('departure_date')?.disabled).toBe(true);
      expect(component['createTravelForm'].get('return_date')?.enabled).toBe(true);
    });

    it('deve habilitar departure_date e return_date quando tipo for "Ida e Volta"', () => {
      component['onSelection']({ value: 'Ida e Volta' } as MatSelectChange);
      fixture.detectChanges();

      expect(component['disableDepartureDate']()).toBe(false);
      expect(component['disableReturnDate']()).toBe(false);
      expect(component['createTravelForm'].get('departure_date')?.enabled).toBe(true);
      expect(component['createTravelForm'].get('return_date')?.enabled).toBe(true);
    });

    it('deve desabilitar ambas as datas e limpar valores quando tipo for desconhecido ou vazio', () => {
      component['onSelection']({ value: 'Ida e Volta' } as MatSelectChange);
      fixture.detectChanges();

      const depCtrl = component['createTravelForm'].get('departure_date')!;
      const retCtrl = component['createTravelForm'].get('return_date')!;
      depCtrl.setValue(moment('2026-12-18'));
      retCtrl.setValue(moment('2026-12-22'));

      component['onSelection']({ value: 'Outro' } as MatSelectChange);
      fixture.detectChanges();

      expect(component['disableDepartureDate']()).toBe(true);
      expect(component['disableReturnDate']()).toBe(true);
      expect(depCtrl.disabled).toBe(true);
      expect(retCtrl.disabled).toBe(true);
      expect(depCtrl.value).toBeNull();
      expect(retCtrl.value).toBeNull();
    });
  });

  describe('Datas de viagem e onlyNumbersAndSlashes()', () => {
    it('deve definir a data mínima de viagem como 01/01/1900', () => {
      expect(component['minTravelDate'].format('YYYY-MM-DD')).toBe('1900-01-01');
    });

    it('deve exigir as datas habilitadas pelo tipo de viagem', () => {
      component['onSelection']({ value: 'Ida e Volta' } as MatSelectChange);
      fixture.detectChanges();

      const depCtrl = component['createTravelForm'].get('departure_date')!;
      const retCtrl = component['createTravelForm'].get('return_date')!;

      expect(depCtrl.hasError('required')).toBe(true);
      expect(retCtrl.hasError('required')).toBe(true);

      depCtrl.setValue(moment('2026-12-18'));
      retCtrl.setValue(moment('2026-12-22'));

      expect(depCtrl.hasError('required')).toBe(false);
      expect(retCtrl.hasError('required')).toBe(false);
    });

    it('deve permitir apenas números e barras em onlyNumbersAndSlashes e bloquear outros caracteres', () => {
      const preventDefaultMock = vi.fn();
      const validEvent = { key: '5', preventDefault: preventDefaultMock } as unknown as KeyboardEvent;
      const slashEvent = { key: '/', preventDefault: preventDefaultMock } as unknown as KeyboardEvent;
      const invalidEvent = { key: 'a', preventDefault: preventDefaultMock } as unknown as KeyboardEvent;

      expect(component['onlyNumbersAndSlashes'](validEvent)).toBe(true);
      expect(component['onlyNumbersAndSlashes'](slashEvent)).toBe(true);
      expect(preventDefaultMock).not.toHaveBeenCalled();

      expect(component['onlyNumbersAndSlashes'](invalidEvent)).toBe(false);
      expect(preventDefaultMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('Mensagens de erro (getErrorMessage)', () => {
    it('deve retornar null quando o controle não existir ou não tiver erros', () => {
      expect(component['getErrorMessage'](null, 'transportation')).toBeNull();

      const control = component['createTravelForm'].get('transportation')!;
      control.setValue('Terrestre');
      expect(component['getErrorMessage'](control, 'transportation')).toBeNull();
    });

    it('deve exibir a mensagem de transporte obrigatório', () => {
      const control = component['createTravelForm'].get('transportation')!;

      expect(component['getErrorMessage'](control, 'transportation')).toBe(
        'O meio de transporte é obrigatório.'
      );
    });

    it('deve priorizar data de partida inválida digitada sobre required', () => {
      const control = component['createTravelForm'].get('departure_date')!;
      control.setErrors({ required: true, matDatepickerParse: { text: '99/99/9999' } });

      expect(component['getErrorMessage'](control, 'departure_date')).toBe(
        'Digite uma data de partida válida (DD/MM/AAAA).'
      );
    });

    it('deve priorizar data mínima sobre a regra da data da consulta', () => {
      const control = component['createTravelForm'].get('departure_date')!;
      control.setErrors({ dateBefore: true, matDatepickerMin: { min: component['minTravelDate'] } });

      expect(component['getErrorMessage'](control, 'departure_date')).toBe(
        'A data de partida deve ser a partir de 01/01/1900.'
      );
    });

    it('deve exibir as mensagens de comparação com a data da consulta', () => {
      const depCtrl = component['createTravelForm'].get('departure_date')!;
      const retCtrl = component['createTravelForm'].get('return_date')!;
      depCtrl.setErrors({ dateBefore: true });
      retCtrl.setErrors({ dateAfter: true });

      expect(component['getErrorMessage'](depCtrl, 'departure_date')).toBe(
        'A data de partida é posterior à data da consulta.'
      );
      expect(component['getErrorMessage'](retCtrl, 'return_date')).toBe(
        'A data de retorno é anterior à data da consulta.'
      );
    });

    it('deve priorizar data de retorno inválida digitada sobre required', () => {
      const control = component['createTravelForm'].get('return_date')!;
      control.setErrors({ required: true, matDatepickerParse: { text: '99/99/9999' } });

      expect(component['getErrorMessage'](control, 'return_date')).toBe(
        'Digite uma data de retorno válida (DD/MM/AAAA).'
      );
    });

    it('deve retornar null para erro sem mensagem mapeada ou campo sem mensagens', () => {
      const control = component['createTravelForm'].get('origin')!;
      control.setErrors({ erroDesconhecido: true });

      expect(component['getErrorMessage'](control, 'origin')).toBeNull();
      expect(component['getErrorMessage'](component['createTravelForm'].get('transportation'), 'campo_inexistente')).toBeNull();
    });
  });

  describe('onSubmit()', () => {
    it('não deve submeter e deve marcar campos como touched quando formulário for inválido', () => {
      const markAllAsTouchedSpy = vi.spyOn(component['createTravelForm'], 'markAllAsTouched');

      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(travelServiceMock.createTravel).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('não deve submeter quando patient_request.id estiver ausente mesmo com formulário válido', async () => {
      await createComponent({ patient_request: {} as PatientRequest });
      component['createTravelForm'].patchValue({ transportation: 'Ônibus' });

      component['onSubmit']();

      expect(travelServiceMock.createTravel).not.toHaveBeenCalled();
    });

    it('deve formatar datas Moment, desabilitar form durante envio, exibir mensagem, notificar canal e fechar dialog no sucesso', () => {
      component['onSelection']({ value: 'Ida e Volta' } as MatSelectChange);
      fixture.detectChanges();

      component['createTravelForm'].patchValue({
        transportation: 'Aéreo',
        type: 'Ida e Volta',
        company: 'LATAM',
        origin: 'Cuiabá',
        destination: 'São Paulo',
        departure_date: moment('2026-12-18'),
        return_date: '2026-12-22',
        description: 'Tratamento especializado',
        os: 'OS-123',
        locator: 'LOC-999',
      });

      const response$ = new Subject<ApiResponse>();
      travelServiceMock.createTravel.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['createTravelForm'].disabled).toBe(true);
      expect(travelServiceMock.createTravel).toHaveBeenCalledWith(120, {
        transportation: 'Aéreo',
        type: 'Ida e Volta',
        company: 'LATAM',
        origin: 'Cuiabá',
        destination: 'São Paulo',
        departure_date: '2026-12-18',
        return_date: '2026-12-22',
        description: 'Tratamento especializado',
        os: 'OS-123',
        locator: 'LOC-999',
      });

      response$.next({ message: 'Viagem registrada pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['createTravelForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Viagem registrada pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response.message não vier preenchida', () => {
      component['createTravelForm'].patchValue({ transportation: 'Terrestre' });
      travelServiceMock.createTravel.mockReturnValueOnce(of({} as ApiResponse));

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Viagem criada com sucesso!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e reabilitar formulário em caso de falha', () => {
      component['createTravelForm'].patchValue({ transportation: 'Terrestre' });
      travelServiceMock.createTravel
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Conflito de data de viagem.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Conflito de data de viagem.'
      );
      expect(component['isSubmitting']()).toBe(false);
      expect(component['createTravelForm'].enabled).toBe(true);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao processar a criação da viagem.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});