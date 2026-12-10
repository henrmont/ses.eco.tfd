// src/app/tfd/components/patient-request-opinions/patient-request-opinion-delete/patient-request-opinion-delete.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { PatientRequestOpinion } from '../../../models/patient-request-opinion.model';
import {
  OpinionAreaType,
  PatientRequestOpinionService,
} from '../../../services/patient-request-opinion.service';
import { PatientRequestOpinionDeleteComponent } from './patient-request-opinion-delete.component';

type PatientRequestOpinionDeleteDialogData = {
  opinion?: PatientRequestOpinion;
  type?: OpinionAreaType;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientRequestOpinionDeleteComponent', () => {
  let component: PatientRequestOpinionDeleteComponent;
  let fixture: ComponentFixture<PatientRequestOpinionDeleteComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let opinionServiceMock: {
    deleteOpinion: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  async function createComponent(
    dialogData: PatientRequestOpinionDeleteDialogData | null = null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestOpinionDeleteComponent],
        providers: [
          { provide: PatientRequestOpinionService, useValue: opinionServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestOpinionDeleteComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestOpinionDeleteComponent);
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

    opinionServiceMock = {
      deleteOpinion: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent({
      type: 'medical',
      opinion: { id: 33 } as PatientRequestOpinion,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, abrir o BroadcastChannel e inicializar isSubmitting em false', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-opinions-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('onSubmit', () => {
    it('deve exibir mensagem de erro e não chamar serviço quando opinion.id ou type estiverem ausentes', async () => {
      await createComponent({
        type: 'medical',
        opinion: {} as PatientRequestOpinion,
      });
      component['onSubmit']();

      await createComponent({
        opinion: { id: 33 } as PatientRequestOpinion,
      });
      component['onSubmit']();

      await createComponent(null);
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(3);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador do parecer ou perfil inválido.'
      );
      expect(opinionServiceMock.deleteOpinion).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
    });

    it('deve remover parecer com mensagem da API, notificar BroadcastChannel e fechar dialog', () => {
      opinionServiceMock.deleteOpinion.mockReturnValue(
        of({ message: 'Parecer excluído!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(opinionServiceMock.deleteOpinion).toHaveBeenCalledWith('medical', 33);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Parecer excluído!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', async () => {
      await createComponent({
        type: 'social',
        opinion: { id: 34 } as PatientRequestOpinion,
      });
      opinionServiceMock.deleteOpinion.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(opinionServiceMock.deleteOpinion).toHaveBeenCalledWith('social', 34);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Parecer removido com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de erro do backend ou padrão em caso de falha e reverter isSubmitting', () => {
      opinionServiceMock.deleteOpinion
        .mockReturnValueOnce(
          throwError(() => ({ error: { message: 'Parecer não pode ser removido.' } }))
        )
        .mockReturnValueOnce(throwError(() => new Error('Erro de rede')));

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Parecer não pode ser removido.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);

      component['onSubmit']();
      fixture.detectChanges();
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Ocorreu um erro ao tentar remover o parecer.'
      );
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});