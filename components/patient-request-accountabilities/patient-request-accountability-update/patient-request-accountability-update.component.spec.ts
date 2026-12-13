// src/app/tfd/components/patient-request-accountabilities/patient-request-accountability-update/patient-request-accountability-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestAccountability } from '../../../models/patient-request-accountability.model';
import { PatientRequestAccountabilityService } from '../../../services/patient-request-accountability.service';
import { PatientRequestAccountabilityUpdateComponent } from './patient-request-accountability-update.component';

interface PatientRequestAccountabilityUpdateDialogData {
  accountability?: PatientRequestAccountability;
}

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestAccountabilityUpdateComponent', () => {
  let component: PatientRequestAccountabilityUpdateComponent;
  let fixture: ComponentFixture<PatientRequestAccountabilityUpdateComponent>;

  let channelInstance: MockBroadcastChannel;
  let accountabilityServiceMock: {
    updateAccountability: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientRequestAccountabilityUpdateDialogData = {
    accountability: {
      id: 88,
      name: 'Prestação Janeiro',
    } as unknown as PatientRequestAccountability,
  };

  async function createComponent(
    dialogData: PatientRequestAccountabilityUpdateDialogData | null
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
        imports: [PatientRequestAccountabilityUpdateComponent],
        providers: [
          { provide: PatientRequestAccountabilityService, useValue: accountabilityServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestAccountabilityUpdateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestAccountabilityUpdateComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    accountabilityServiceMock = {
      updateAccountability: vi.fn(),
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

  it('deve criar o componente, abrir o BroadcastChannel e iniciar o formulário com o nome atual', () => {
    expect(component).toBeTruthy();
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-accountabilities-channel');
    expect(component['isSubmitting']()).toBe(false);
    expect(component['updateAccountabilityForm']).toBeDefined();
    expect(component['updateAccountabilityForm'].get('name')?.value).toBe('Prestação Janeiro');
    expect(component['updateAccountabilityForm'].valid).toBe(true);
    expect(component['updateAccountabilityForm'].enabled).toBe(true);
    expect(component['errorMessages']['name']).toEqual([
      { type: 'required', message: 'O nome da prestação de contas é obrigatório.' },
    ]);
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();
    expect(channelInstance.close).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['accountability sem name', { accountability: { id: 88 } as PatientRequestAccountability }],
    ['dados sem accountability', {}],
    ['MAT_DIALOG_DATA nulo', null],
  ])('deve iniciar o formulário com name nulo e inválido quando %s', async (_label, dialogData) => {
    await createComponent(dialogData as PatientRequestAccountabilityUpdateDialogData | null);

    expect(component['updateAccountabilityForm'].get('name')?.value).toBeNull();
    expect(component['updateAccountabilityForm'].invalid).toBe(true);
  });

  it('deve validar o campo obrigatório name', () => {
    const form = component['updateAccountabilityForm'];
    const nameCtrl = form.get('name')!;

    form.patchValue({ name: '' });
    expect(nameCtrl.hasError('required')).toBe(true);
    expect(form.invalid).toBe(true);

    form.patchValue({ name: 'Prestação Renomeada' });
    expect(nameCtrl.hasError('required')).toBe(false);
    expect(form.valid).toBe(true);
  });

  it('não deve quebrar o effect quando o formulário ainda não existir', () => {
    component['updateAccountabilityForm'] = undefined as unknown as FormGroup;
    component['isSubmitting'].set(true);

    expect(() => fixture.detectChanges()).not.toThrow();
    expect(component['updateAccountabilityForm']).toBeUndefined();
  });

  describe('onSubmit()', () => {
    it('não deve submeter e deve marcar campos como touched quando formulário for inválido', () => {
      component['updateAccountabilityForm'].patchValue({ name: '' });
      const markAllAsTouchedSpy = vi.spyOn(
        component['updateAccountabilityForm'],
        'markAllAsTouched'
      );

      component['onSubmit']();

      expect(markAllAsTouchedSpy).toHaveBeenCalledTimes(1);
      expect(component['updateAccountabilityForm'].get('name')?.touched).toBe(true);
      expect(accountabilityServiceMock.updateAccountability).not.toHaveBeenCalled();
      expect(messageServiceMock.showMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it.each([
      [
        'accountability sem id',
        { accountability: { name: 'Sem ID' } as PatientRequestAccountability },
      ],
      ['dados sem accountability', {}],
      ['MAT_DIALOG_DATA nulo', null],
    ])(
      'não deve submeter e deve exibir mensagem de erro quando accountabilityId estiver ausente (%s)',
      async (_label, dialogData) => {
        await createComponent(dialogData as PatientRequestAccountabilityUpdateDialogData | null);
        component['updateAccountabilityForm'].patchValue({ name: 'Nome válido' });

        component['onSubmit']();

        expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
          'Identificador da prestação de contas não encontrado.'
        );
        expect(accountabilityServiceMock.updateAccountability).not.toHaveBeenCalled();
        expect(component['isSubmitting']()).toBe(false);
        expect(dialogRefMock.close).not.toHaveBeenCalled();
      }
    );

    it('não deve iniciar nova submissão se já estiver submetendo', () => {
      const response$ = new Subject<ApiResponse>();
      accountabilityServiceMock.updateAccountability.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();
      expect(component['isSubmitting']()).toBe(true);

      component['onSubmit']();
      expect(accountabilityServiceMock.updateAccountability).toHaveBeenCalledTimes(1);
    });

    it('deve desabilitar form durante envio, exibir mensagem da API, notificar canal e fechar dialog no sucesso', () => {
      component['updateAccountabilityForm'].patchValue({ name: 'Prestação Renomeada' });
      const response$ = new Subject<ApiResponse>();
      accountabilityServiceMock.updateAccountability.mockReturnValueOnce(response$);

      component['onSubmit']();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(true);
      expect(component['updateAccountabilityForm'].disabled).toBe(true);
      expect(accountabilityServiceMock.updateAccountability).toHaveBeenCalledWith(88, {
        name: 'Prestação Renomeada',
      });

      response$.next({ message: 'Prestação atualizada pela API!' } as ApiResponse);
      response$.complete();
      fixture.detectChanges();

      expect(component['isSubmitting']()).toBe(false);
      expect(component['updateAccountabilityForm'].enabled).toBe(true);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Prestação atualizada pela API!');
      expect(channelInstance.postMessage).toHaveBeenCalledTimes(1);
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it.each([
      ['response sem message', {}],
      ['response nula', null],
    ])('deve usar mensagem padrão de sucesso quando %s', (_label, response) => {
      accountabilityServiceMock.updateAccountability.mockReturnValueOnce(of(response));

      component['onSubmit']();
      fixture.detectChanges();

      expect(accountabilityServiceMock.updateAccountability).toHaveBeenCalledWith(88, {
        name: 'Prestação Janeiro',
      });
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Prestação de contas atualizada com sucesso!'
      );
      expect(channelInstance.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend ou fallback e reabilitar formulário em caso de falha', () => {
      accountabilityServiceMock.updateAccountability
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Já existe uma prestação com esse nome.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')))
        .mockReturnValueOnce(throwError(() => null));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Já existe uma prestação com esse nome.'
      );
      expect(component['isSubmitting']()).toBe(false);
      expect(component['updateAccountabilityForm'].enabled).toBe(true);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro ao atualizar a prestação de contas.'
      );
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenLastCalledWith(
        'Ocorreu um erro ao atualizar a prestação de contas.'
      );
      expect(accountabilityServiceMock.updateAccountability).toHaveBeenCalledTimes(3);
      expect(channelInstance.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });
  });
});