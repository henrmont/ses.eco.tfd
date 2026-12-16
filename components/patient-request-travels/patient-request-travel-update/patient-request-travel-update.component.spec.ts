// src/app/tfd/components/patient-request-travels/patient-request-travel-update/patient-request-travel-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSelectChange } from '@angular/material/select';
import moment from 'moment';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';
import { PatientRequestTravelUpdateComponent } from './patient-request-travel-update.component';

type PatientRequestTravelUpdateDialogData = {
  travel?: PatientRequestTravel;
  consultation_date?: string | Date | null;
};

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestTravelUpdateComponent', () => {
  let component: PatientRequestTravelUpdateComponent;
  let fixture: ComponentFixture<PatientRequestTravelUpdateComponent>;

  let channelInstance: MockBroadcastChannel;
  let travelServiceMock: {
    updateTravel: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientRequestTravelUpdateDialogData = {
    travel: {
      id: 410,
      transportation: 'Aéreo',
      type: 'Ida e Volta',
      company: 'LATAM',
      origin: 'Cuiabá',
      destination: 'São Paulo',
      departure_date: '2026-12-18',
      return_date: '2026-12-22',
      description: 'Retorno ambulatorial',
      os: 'OS-410',
      locator: 'LOC-410',
      patient_request: {
        consultation_date: '2026-12-20',
      },
    } as unknown as PatientRequestTravel,
  };

  async function createComponent(
    dialogData: PatientRequestTravelUpdateDialogData | null,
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
        imports: [PatientRequestTravelUpdateComponent],
        providers: [
          { provide: PatientRequestTravelService, useValue: travelServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestTravelUpdateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestTravelUpdateComponent);
    component = fixture.componentInstance;

    if (!options?.skipInitialDetectChanges) {
      fixture.detectChanges();
    }
  }

  beforeEach(async () => {
    travelServiceMock = {
      updateTravel: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel e preencher o formulário com dados da viagem', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['disableDepartureDate']()).toBe(false);
    expect(component['disableReturnDate']()).toBe(false);
    expect(component['updateTravelForm'].value).toMatchObject({
      transportation: 'Aéreo',
      type: 'Ida e Volta',
      company: 'LATAM',
      origin: 'Cuiabá',
      destination: 'São Paulo',
      description: 'Retorno ambulatorial',
      os: 'OS-410',
      locator: 'LOC-410',
    });
    expect(moment.isMoment(component['updateTravelForm'].get('departure_date')?.value)).toBe(true);
    expect(moment.isMoment(component['updateTravelForm'].get('return_date')?.value)).toBe(true);
  });

  it('deve inicializar com datas desabilitadas quando travel.type não vier informado e aceitar consultation_date no dialogData', async () => {
    await createComponent({
      travel: { id: 411 } as unknown as PatientRequestTravel,
      consultation_date: '2026-12-25',
    });

    expect(component['disableDepartureDate']()).toBe(true);
    expect(component['disableReturnDate']()).toBe(true);
    expect(component['updateTravelForm'].get('departure_date')?.disabled).toBe(true);
    expect(component['updateTravelForm'].get('return_date')?.disabled).toBe(true);
    expect(component['updateTravelForm'].get('departure_date')?.value).toBeNull();
    expect(component['updateTravelForm'].get('return_date')?.value).toBeNull();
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
      expect(component['updateTravelForm'].get('departure_date')?.enabled).toBe(true);
      expect(component['updateTravelForm'].get('return_date')?.disabled).toBe(true);
    });

    it('deve habilitar apenas return_date quando tipo for "Volta"', () => {
      component['onSelection']({ value: 'Volta' } as MatSelectChange);
      fixture.detectChanges();

      expect(component['disableDepartureDate']()).toBe(true);
      expect(component['disableReturnDate']()).toBe(false);
      expect(component['updateTravelForm'].get('departure_date')?.disabled).toBe(true);
      expect(component['updateTravelForm'].get('return_date')?.enabled).toBe(true);
    });

    it('deve habilitar departure_date e return_date quando tipo for "Ida e Volta"', () => {
      component['onSelection']({ value: 'Ida e Volta' } as MatSelectChange);
      fixture.detectChanges();

      expect(component['disableDepartureDate']()).toBe(false);
      expect(component['disableReturnDate']()).toBe(false);
      expect(component['updateTravelForm'].get('departure_date')?.enabled).toBe(true);
      expect(component['updateTravelForm'].get('return_date')?.enabled).toBe(true);
    });

    it('deve desabilitar ambas as datas e limpar valores quando tipo for desconhecido ou vazio', () => {
      const depCtrl = component['updateTravelForm'].get('departure_date')!;
      const retCtrl = component['updateTravelForm'].get('return_date')!;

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

    it('deve carregar as datas existentes da viagem sem erros', () => {
      const depCtrl = component['updateTravelForm'].get('departure_date')!;
      const retCtrl = component['updateTravelForm'].get('return_date')!;

      expect(depCtrl.value.format('YYYY-MM-DD')).toBe('2026-12-18');
      expect(retCtrl.value.format('YYYY-MM-DD')).toBe('2026-12-22');
      expect(depCtrl.errors).toBeNull();
      expect(retCtrl.errors).toBeNull();
    });

    it('deve exigir as datas habilitadas quando forem apagadas', () => {
      const depCtrl = component['updateTravelForm'].get('departure_date')!;
      const retCtrl = component['updateTravelForm'].get('return_date')!;

      depCtrl.setValue(null);
      retCtrl.setValue(null);

      expect(depCtrl.hasError('required')).toBe(true);
      expect(retCtrl.hasError('required')).toBe(true);
      expect(component['updateTravelForm'].invalid).toBe(true);
    });

    it('deve permitir apenas números e barras em onlyNumbersAndSlashes e bloquear outros caracteres', () => {
      const preventDefaultMock = vi.fn();
      const validEvent = { key: '8', preventDefault: preventDefaultMock } as unknown as KeyboardEvent;
      const slashEvent = { key: '/', preventDefault: preventDefaultMock } as unknown as KeyboardEvent;
      const invalidEvent = { key: 'x', preventDefault: preventDefaultMock } as unknown as KeyboardEvent;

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
      expect(
        component['getErrorMessage'](component['updateTravelForm'].get('transportation'), 'transportation')
      ).toBeNull();
    });

    it('deve exibir a mensagem de transporte obrigatório', () => {
      const control = component['updateTravelForm'].get('transportation')!;
      control.setValue(null);

      expect(component['getErrorMessage'](control, 'transportation')).toBe(
        'O meio de transporte é obrigatório.'
      );
    });

    it('deve priorizar data de partida inválida digitada sobre required', () => {
      const control = component['updateTravelForm'].get('departure_date')!;
      control.setErrors({ required: true, matDatepickerParse: { text: '99/99/9999' } });

      expect(component['getErrorMessage'](control, 'departure_date')).toBe(
        'Digite uma data de partida válida (DD/MM/AAAA).'
      );
    });

    it('deve priorizar data mínima sobre a regra da data da consulta', () => {
      const control = component['updateTravelForm'].get('return_date')!;
      control.setErrors({ dateAfter: true, matDatepickerMin: { min: component['minTravelDate'] } });

      expect(component['getErrorMessage'](control, 'return_date')).toBe(
        'A data de retorno deve ser a partir de 01/01/1900.'
      );
    });

    it('deve exibir as mensagens de comparação com a data da consulta', () => {
      const depCtrl = component['updateTravelForm'].get('departure_date')!;
      const retCtrl = component['updateTravelForm'].get('return_date')!;
      depCtrl.setErrors({ dateBefore: true });
      retCtrl.setErrors({ dateAfter: true });

      expect(component['getErrorMessage'](depCtrl, 'departure_date')).toBe(
        'A data de partida é posterior à data da consulta.'
      );
      expect(component['getErrorMessage'](retCtrl, 'return_date')).toBe(
        'A data de retorno é anterior à data da consulta.'
      );
    });

    it('deve retornar null para erro sem mensagem mapeada ou campo sem mensagens', () => {
      const control = component['updateTravelForm'].get('origin')!;
      control.setErrors({ erroDesconhecido: true });

      expect(component['getErrorMessage'](control, 'origin')).toBeNull();
      expect(
        component['getErrorMessage'](component['updateTravelForm'].get('transportation'), 'campo_inexistente')
      ).toBeNull();
    });
  });

  describe('onSubmit()', () => {
    it('deve exibir mensagem de ID não encontrado quando travel.id estiver ausente', async () => {
      await createComponent({ travel: {} as PatientRequestTravel });

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da viagem não encontrado.'
      );
      expect(travelServiceMock.updateTravel).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('não deve submeter e deve marcar campos como touched quando formulário for inválido', () => {
      const markAllAsTouchedSpy = vi.spyOn(component['updateTravelForm'], 'markAllAsTouched');
      component['updateTravelForm'].patchValue({ transportation: null });

      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(travelServiceMock.updateTravel).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve formatar datas Moment, desabilitar form durante envio, exibir mensagem, notificar canal e fechar dialog no sucesso', () => {
      component['updateTravelForm'].patchValue({
        transportation: 'Aéreo',
        type: 'Ida e Volta',
        company: 'AZUL',
        origin: 'Cuiabá',
        destination: 'Brasília',
        departure_date: moment('2026-12-18'),
        return_date: '2026-12-22',
        description: 'Atualizado',
        os: 'OS-410',
        locator: 'LOC-410',
      });

      const response$ = new Subject<ApiResponse>();
      travelServiceMock.updateTravel.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['updateTravelForm'].disabled).toBe(true);
      expect(travelServiceMock.updateTravel).toHaveBeenCalledWith(410, {
        transportation: 'Aéreo',
        type: 'Ida e Volta',
        company: 'AZUL',
        origin: 'Cuiabá',
        destination: 'Brasília',
        departure_date: '2026-12-18',
        return_date: '2026-12-22',
        description: 'Atualizado',
        os: 'OS-410',
        locator: 'LOC-410',
      });

      response$.next({ message: 'Viagem alterada pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['updateTravelForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Viagem alterada pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve usar mensagem padrão de sucesso quando response.message não vier preenchida', () => {
      travelServiceMock.updateTravel.mockReturnValueOnce(of({} as ApiResponse));

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Viagem atualizada com sucesso!');
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e reabilitar formulário em caso de falha', () => {
      travelServiceMock.updateTravel
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Viagem já finalizada.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Viagem já finalizada.');
      expect(component['isSubmitting']()).toBe(false);
      expect(component['updateTravelForm'].enabled).toBe(true);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao processar a atualização da viagem.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});