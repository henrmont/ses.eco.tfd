// src/app/tfd/components/patient-request-travels/patient-request-travel-create/patient-request-travel-create.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSelectChange } from '@angular/material/select';
import { MatDatepickerInputEvent } from '@angular/material/datepicker';
import moment, { Moment } from 'moment';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestTravelCreateComponent,
  PatientRequestTravelCreateDialogData,
} from './patient-request-travel-create.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { CustomValidators } from '../../../../core/validators/custom.validator';
import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestTravelCreateComponent', () => {
  let component: PatientRequestTravelCreateComponent;
  let fixture: ComponentFixture<PatientRequestTravelCreateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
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
      id: 33,
      consultation_date: '2026-12-15',
    } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestTravelCreateDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestTravelCreateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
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
    vi.spyOn(CustomValidators, 'dateBeforeValidator').mockReturnValue(() => null);
    vi.spyOn(CustomValidators, 'dateAfterValidator').mockReturnValue(() => null);

    travelServiceMock = {
      createTravel: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel e inicializar o formulário', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['createTravelForm']).toBeDefined();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['disableDepartureDate']()).toBe(true);
    expect(component['disableReturnDate']()).toBe(true);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Controle de tipo de viagem e datas', () => {
    it('deve habilitar apenas departure_date quando o tipo for "Ida"', () => {
      component['onSelection']({ value: 'Ida' } as MatSelectChange);
      fixture.detectChanges();

      expect(component['disableDepartureDate']()).toBe(false);
      expect(component['disableReturnDate']()).toBe(true);
      expect(component['createTravelForm'].get('departure_date')?.enabled).toBe(true);
      expect(component['createTravelForm'].get('return_date')?.disabled).toBe(true);
    });

    it('deve habilitar apenas return_date quando o tipo for "Volta"', () => {
      component['onSelection']({ value: 'Volta' } as MatSelectChange);
      fixture.detectChanges();

      expect(component['disableDepartureDate']()).toBe(true);
      expect(component['disableReturnDate']()).toBe(false);
      expect(component['createTravelForm'].get('departure_date')?.disabled).toBe(true);
      expect(component['createTravelForm'].get('return_date')?.enabled).toBe(true);
    });

    it('deve habilitar departure_date e return_date quando o tipo for "Ida e Volta"', () => {
      component['onSelection']({ value: 'Ida e Volta' } as MatSelectChange);
      fixture.detectChanges();

      expect(component['disableDepartureDate']()).toBe(false);
      expect(component['disableReturnDate']()).toBe(false);
      expect(component['createTravelForm'].get('departure_date')?.enabled).toBe(true);
      expect(component['createTravelForm'].get('return_date')?.enabled).toBe(true);
    });

    it('deve desabilitar e limpar datas quando o tipo não for Ida, Volta ou Ida e Volta', () => {
      component['onSelection']({ value: 'Ida e Volta' } as MatSelectChange);
      fixture.detectChanges();

      const depCtrl = component['createTravelForm'].get('departure_date');
      depCtrl?.setValue(moment('2026-12-10'));

      component['onSelection']({ value: 'Outro' } as MatSelectChange);
      fixture.detectChanges();

      expect(component['disableDepartureDate']()).toBe(true);
      expect(component['disableReturnDate']()).toBe(true);
      expect(depCtrl?.disabled).toBe(true);
      expect(depCtrl?.value).toBeNull();
    });

    it('deve atualizar departure_date e return_date ao receber eventos válidos do datepicker', () => {
      component['onSelection']({ value: 'Ida e Volta' } as MatSelectChange);
      fixture.detectChanges();

      const depDate = moment('2026-12-10');
      const retDate = moment('2026-12-20');

      component['setDepartureDate']({
        value: depDate,
      } as MatDatepickerInputEvent<Moment | Date | null>);
      component['setReturnDate']({
        value: retDate,
      } as MatDatepickerInputEvent<Moment | Date | null>);

      const depCtrl = component['createTravelForm'].get('departure_date');
      const retCtrl = component['createTravelForm'].get('return_date');

      expect(depCtrl?.value).toEqual(depDate);
      expect(depCtrl?.dirty).toBe(true);
      expect(retCtrl?.value).toEqual(retDate);
      expect(retCtrl?.dirty).toBe(true);
    });

    it('deve ignorar data inválida ou nula nos eventos do datepicker', () => {
      component['onSelection']({ value: 'Ida e Volta' } as MatSelectChange);
      fixture.detectChanges();

      component['setDepartureDate']({
        value: null,
      } as MatDatepickerInputEvent<Moment | Date | null>);
      component['setReturnDate']({
        value: moment('data-invalida'),
      } as MatDatepickerInputEvent<Moment | Date | null>);

      expect(component['createTravelForm'].get('departure_date')?.value).toBeNull();
      expect(component['createTravelForm'].get('return_date')?.value).toBeNull();
    });
  });

  describe('onlyNumbersAndSlashes', () => {
    it('deve permitir números e barras e bloquear outros caracteres', () => {
      const preventDefault = vi.fn();

      expect(
        component['onlyNumbersAndSlashes']({ key: '5', preventDefault } as unknown as KeyboardEvent)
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

  describe('Envio do formulário (onSubmit)', () => {
    it('não deve chamar createTravel quando o formulário for inválido ou requestId estiver ausente', async () => {
      component['onSubmit']();
      expect(travelServiceMock.createTravel).not.toHaveBeenCalled();
      expect(component['createTravelForm'].get('transportation')?.touched).toBe(true);

      await createComponent(null);
      component['createTravelForm'].patchValue({ transportation: 'Ônibus' });
      component['onSubmit']();
      expect(travelServiceMock.createTravel).not.toHaveBeenCalled();
    });

    it('deve desabilitar formulário durante submissão, formatar datas e concluir no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      travelServiceMock.createTravel.mockReturnValue(pending$.asObservable());

      component['onSelection']({ value: 'Ida e Volta' } as MatSelectChange);
      fixture.detectChanges();

      component['createTravelForm'].patchValue({
        transportation: 'Aéreo',
        type: 'Ida e Volta',
        company: 'LATAM',
        origin: 'Cuiabá',
        destination: 'São Paulo',
        departure_date: moment('2026-12-10'),
        return_date: moment('2026-12-20'),
        description: 'Consulta especializada',
        os: 'OS-123',
        locator: 'ABC123',
      });

      component['onSubmit']();

      expect(component['isSubmitting']()).toBe(true);
      expect(travelServiceMock.createTravel).toHaveBeenCalledWith(
        33,
        expect.objectContaining({
          transportation: 'Aéreo',
          type: 'Ida e Volta',
          departure_date: '2026-12-10',
          return_date: '2026-12-20',
          os: 'OS-123',
          locator: 'ABC123',
        })
      );

      pending$.next({ message: 'Viagem cadastrada!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Viagem cadastrada!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      travelServiceMock.createTravel.mockReturnValue(of({} as ApiResponse));

      component['createTravelForm'].patchValue({
        transportation: 'Terrestre',
        departure_date: '2026-12-10',
        return_date: '2026-12-20',
      });

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Viagem criada com sucesso!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      component['createTravelForm'].patchValue({ transportation: 'Terrestre' });

      travelServiceMock.createTravel.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Conflito de passagem.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Conflito de passagem.');
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      travelServiceMock.createTravel.mockReturnValueOnce(
        throwError(() => new Error('Erro inesperado'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao processar a criação da viagem.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});