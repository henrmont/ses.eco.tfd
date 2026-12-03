// src/app/tfd/components/patient-request-travels/patient-request-travel-update/patient-request-travel-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSelectChange } from '@angular/material/select';
import { MatDatepickerInputEvent } from '@angular/material/datepicker';
import moment, { Moment } from 'moment';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestTravelUpdateComponent,
  PatientRequestTravelUpdateDialogData,
} from './patient-request-travel-update.component';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { CustomValidators } from '../../../../core/validators/custom.validator';
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestTravelUpdateComponent', () => {
  let component: PatientRequestTravelUpdateComponent;
  let fixture: ComponentFixture<PatientRequestTravelUpdateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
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
      id: 33,
      transportation: 'Aéreo',
      type: 'Ida e Volta',
      company: 'LATAM',
      origin: 'Cuiabá',
      destination: 'São Paulo',
      departure_date: '2026-12-10',
      return_date: '2026-12-20',
      description: 'Consulta especializada',
      os: 'OS-123',
      locator: 'ABC123',
      patient_request: {
        consultation_date: '2026-12-15',
      },
    } as unknown as PatientRequestTravel,
  };

  async function createComponent(
    dialogData: PatientRequestTravelUpdateDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestTravelUpdateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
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
      updateTravel: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel e preencher o formulário com os dados da viagem', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-travels-channel');
    expect(component['updateTravelForm']).toBeDefined();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['disableDepartureDate']()).toBe(false);
    expect(component['disableReturnDate']()).toBe(false);

    const raw = component['updateTravelForm'].getRawValue();
    expect(raw.transportation).toBe('Aéreo');
    expect(raw.type).toBe('Ida e Volta');
    expect(raw.company).toBe('LATAM');
    expect(raw.origin).toBe('Cuiabá');
    expect(raw.destination).toBe('São Paulo');
    expect(moment.isMoment(raw.departure_date)).toBe(true);
    expect(raw.departure_date.format('YYYY-MM-DD')).toBe('2026-12-10');
    expect(moment.isMoment(raw.return_date)).toBe(true);
    expect(raw.return_date.format('YYYY-MM-DD')).toBe('2026-12-20');
    expect(raw.os).toBe('OS-123');
    expect(raw.locator).toBe('ABC123');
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
      expect(component['updateTravelForm'].get('departure_date')?.enabled).toBe(true);
      expect(component['updateTravelForm'].get('return_date')?.disabled).toBe(true);
    });

    it('deve habilitar apenas return_date quando o tipo for "Volta"', () => {
      component['onSelection']({ value: 'Volta' } as MatSelectChange);
      fixture.detectChanges();

      expect(component['disableDepartureDate']()).toBe(true);
      expect(component['disableReturnDate']()).toBe(false);
      expect(component['updateTravelForm'].get('departure_date')?.disabled).toBe(true);
      expect(component['updateTravelForm'].get('return_date')?.enabled).toBe(true);
    });

    it('deve desabilitar e limpar datas quando o tipo não for Ida, Volta ou Ida e Volta', () => {
      component['onSelection']({ value: 'Outro' } as MatSelectChange);
      fixture.detectChanges();

      const depCtrl = component['updateTravelForm'].get('departure_date');
      const retCtrl = component['updateTravelForm'].get('return_date');

      expect(component['disableDepartureDate']()).toBe(true);
      expect(component['disableReturnDate']()).toBe(true);
      expect(depCtrl?.disabled).toBe(true);
      expect(depCtrl?.value).toBeNull();
      expect(retCtrl?.disabled).toBe(true);
      expect(retCtrl?.value).toBeNull();
    });

    it('deve atualizar departure_date e return_date ao receber eventos válidos do datepicker', () => {
      const depDate = moment('2026-12-11');
      const retDate = moment('2026-12-22');

      component['setDepartureDate']({
        value: depDate,
      } as MatDatepickerInputEvent<Moment | Date | null>);
      component['setReturnDate']({
        value: retDate,
      } as MatDatepickerInputEvent<Moment | Date | null>);

      const depCtrl = component['updateTravelForm'].get('departure_date');
      const retCtrl = component['updateTravelForm'].get('return_date');

      expect(depCtrl?.value).toEqual(depDate);
      expect(depCtrl?.dirty).toBe(true);
      expect(retCtrl?.value).toEqual(retDate);
      expect(retCtrl?.dirty).toBe(true);
    });

    it('deve ignorar data nula ou inválida nos eventos do datepicker', async () => {
      await createComponent({
        travel: {
          id: 33,
          transportation: 'Aéreo',
          type: 'Ida e Volta',
        } as unknown as PatientRequestTravel,
      });

      component['setDepartureDate']({
        value: null,
      } as MatDatepickerInputEvent<Moment | Date | null>);
      component['setReturnDate']({
        value: moment('data-invalida'),
      } as MatDatepickerInputEvent<Moment | Date | null>);

      expect(component['updateTravelForm'].get('departure_date')?.value).toBeNull();
      expect(component['updateTravelForm'].get('return_date')?.value).toBeNull();
    });
  });

  describe('onlyNumbersAndSlashes', () => {
    it('deve permitir números e barras e bloquear outros caracteres', () => {
      const preventDefault = vi.fn();

      expect(
        component['onlyNumbersAndSlashes']({ key: '8', preventDefault } as unknown as KeyboardEvent)
      ).toBe(true);
      expect(
        component['onlyNumbersAndSlashes']({ key: '/', preventDefault } as unknown as KeyboardEvent)
      ).toBe(true);
      expect(preventDefault).not.toHaveBeenCalled();

      expect(
        component['onlyNumbersAndSlashes']({ key: 'x', preventDefault } as unknown as KeyboardEvent)
      ).toBe(false);
      expect(preventDefault).toHaveBeenCalledTimes(1);
    });
  });

  describe('Atualização da viagem (onSubmit)', () => {
    it('deve exibir mensagem quando travelId estiver ausente e não chamar updateTravel', async () => {
      await createComponent(null);

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador da viagem não encontrado.'
      );
      expect(travelServiceMock.updateTravel).not.toHaveBeenCalled();
    });

    it('não deve chamar updateTravel quando o formulário for inválido', () => {
      component['updateTravelForm'].patchValue({ transportation: null });

      component['onSubmit']();

      expect(travelServiceMock.updateTravel).not.toHaveBeenCalled();
      expect(component['updateTravelForm'].get('transportation')?.touched).toBe(true);
    });

    it('deve desabilitar formulário durante submissão, formatar datas e concluir no sucesso', () => {
      const pending$ = new Subject<ApiResponse>();
      travelServiceMock.updateTravel.mockReturnValue(pending$.asObservable());

      component['onSubmit']();

      expect(component['isSubmitting']()).toBe(true);
      expect(travelServiceMock.updateTravel).toHaveBeenCalledWith(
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

      pending$.next({ message: 'Viagem atualizada!' } as ApiResponse);
      pending$.complete();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Viagem atualizada!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando response não trouxer message', () => {
      travelServiceMock.updateTravel.mockReturnValue(of({} as ApiResponse));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Viagem atualizada com sucesso!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro da API ou fallback e não fechar dialog em caso de falha', () => {
      travelServiceMock.updateTravel.mockReturnValueOnce(
        throwError(() => ({ error: { message: 'Viagem já faturada.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Viagem já faturada.');
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      travelServiceMock.updateTravel.mockReturnValueOnce(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao processar a atualização da viagem.'
      );
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});