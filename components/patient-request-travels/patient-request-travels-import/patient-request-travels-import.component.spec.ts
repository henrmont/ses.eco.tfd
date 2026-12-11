// src/app/tfd/components/patient-request-travels/patient-request-travels-import/patient-request-travels-import.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDatepickerInputEvent } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import moment, { Moment } from 'moment';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestTravelService } from '../../../services/patient-request-travel.service';
import { PatientRequestTravelsImportComponent } from './patient-request-travels-import.component';

type PatientRequestTravelsImportDialogData = Record<string, unknown>;
type DatepickerEvent = MatDatepickerInputEvent<Moment | Date | null>;

describe('PatientRequestTravelsImportComponent', () => {
  let component: PatientRequestTravelsImportComponent;
  let fixture: ComponentFixture<PatientRequestTravelsImportComponent>;

  let travelServiceMock: {
    importTravels: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  async function createComponent(
    dialogData: PatientRequestTravelsImportDialogData | null = null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestTravelsImportComponent],
        providers: [
          { provide: PatientRequestTravelService, useValue: travelServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestTravelsImportComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestTravelsImportComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    travelServiceMock = {
      importTravels: vi.fn(),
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
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente e inicializar importTicketForm com isSubmitting falso', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['importTicketForm']).toBeDefined();
    expect(component['importTicketForm'].get('import_at')?.value).toBeNull();
    expect(component['importTicketForm'].invalid).toBe(true);
  });

  describe('setImportDate() e onlyNumbersAndSlashes()', () => {
    it('deve atualizar import_at com Moment válido e marcar controle como dirty', () => {
      const ctrl = component['importTicketForm'].get('import_at')!;

      component['setImportDate']({
        value: new Date(2026, 11, 11),
      } as unknown as DatepickerEvent);

      expect(moment.isMoment(ctrl.value)).toBe(true);
      expect(ctrl.value.format('YYYY-MM-DD')).toBe('2026-12-11');
      expect(ctrl.dirty).toBe(true);
    });

    it('deve ignorar valor nulo ou data Moment inválida em setImportDate()', () => {
      const ctrl = component['importTicketForm'].get('import_at')!;

      component['setImportDate']({ value: null } as unknown as DatepickerEvent);
      component['setImportDate']({
        value: moment.invalid(),
      } as unknown as DatepickerEvent);

      expect(ctrl.value).toBeNull();
      expect(ctrl.dirty).toBe(false);
    });

    it('deve permitir apenas números e barras em onlyNumbersAndSlashes() e bloquear outros caracteres', () => {
      const preventDefaultMock = vi.fn();
      const digitEvent = { key: '9', preventDefault: preventDefaultMock } as unknown as KeyboardEvent;
      const slashEvent = { key: '/', preventDefault: preventDefaultMock } as unknown as KeyboardEvent;
      const letterEvent = { key: 'm', preventDefault: preventDefaultMock } as unknown as KeyboardEvent;

      expect(component['onlyNumbersAndSlashes'](digitEvent)).toBe(true);
      expect(component['onlyNumbersAndSlashes'](slashEvent)).toBe(true);
      expect(preventDefaultMock).not.toHaveBeenCalled();

      expect(component['onlyNumbersAndSlashes'](letterEvent)).toBe(false);
      expect(preventDefaultMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('onImportTicketSubmit()', () => {
    it('não deve submeter e deve marcar controles como touched quando o formulário for inválido', () => {
      const markAllAsTouchedSpy = vi.spyOn(
        component['importTicketForm'],
        'markAllAsTouched'
      );

      component['onImportTicketSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(travelServiceMock.importTravels).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve formatar data Moment, desabilitar form durante envio, exibir mensagem e fechar dialog no sucesso', () => {
      component['importTicketForm'].patchValue({
        import_at: moment('2026-12-11'),
      });

      const response$ = new Subject<ApiResponse>();
      travelServiceMock.importTravels.mockReturnValueOnce(response$);

      component['onImportTicketSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['importTicketForm'].disabled).toBe(true);
      expect(travelServiceMock.importTravels).toHaveBeenCalledWith({
        import_at: '2026-12-11',
      });

      response$.next({ message: 'Importação concluída pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['importTicketForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Importação concluída pela API!'
      );
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve aceitar import_at não-Moment e usar mensagem padrão de sucesso quando response.message estiver ausente', () => {
      component['importTicketForm'].patchValue({
        import_at: '2026-12-11',
      });
      travelServiceMock.importTravels.mockReturnValueOnce(of({} as ApiResponse));

      component['onImportTicketSubmit']();

      expect(travelServiceMock.importTravels).toHaveBeenCalledWith({
        import_at: '2026-12-11',
      });
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Passagens importadas com sucesso!'
      );
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e reabilitar formulário em caso de falha', () => {
      component['importTicketForm'].patchValue({
        import_at: moment('2026-12-11'),
      });

      travelServiceMock.importTravels
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Arquivo de importação inválido.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onImportTicketSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Arquivo de importação inválido.'
      );
      expect(component['isSubmitting']()).toBe(false);
      expect(component['importTicketForm'].enabled).toBe(true);
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onImportTicketSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao processar a importação das passagens.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});