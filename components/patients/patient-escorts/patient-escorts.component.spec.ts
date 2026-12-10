// src/app/tfd/components/patients/patient-escorts/patient-escorts.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { PatientCare } from '../../../models/patient-care.model';
import { PatientEscort } from '../../../models/patient-escort.model';
import { PatientService } from '../../../services/patient.service';
import { PatientEscortCreateComponent } from '../patient-escort-create/patient-escort-create.component';
import { PatientEscortDeleteComponent } from '../patient-escort-delete/patient-escort-delete.component';
import { PatientEscortDetailComponent } from '../patient-escort-detail/patient-escort-detail.component';
import { PatientEscortRequirementComponent } from '../patient-escort-requirement/patient-escort-requirement.component';
import { PatientEscortUpdateComponent } from '../patient-escort-update/patient-escort-update.component';
import { PatientEscortsComponent } from './patient-escorts.component';

type PatientEscortDialogData = {
  patient_care?: PatientCare;
  patient_escort?: PatientEscort;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
}

describe('PatientEscortsComponent', () => {
  let component: PatientEscortsComponent;
  let fixture: ComponentFixture<PatientEscortsComponent>;
  let dialogOpenSpy: ReturnType<typeof vi.spyOn>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientServiceMock: {
    getPatientEscorts: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };

  const baseDialogData: PatientEscortDialogData = {
    patient_care: {
      id: 25,
    } as unknown as PatientCare,
  };

  const sampleEscorts: PatientEscort[] = [
    {
      id: 1,
      name: 'Ana Clara',
      document: '11144477705',
      cns: '700000000000001',
    } as unknown as PatientEscort,
    {
      id: 2,
      name: 'Nome Muito Longo de Acompanhante Para Testar Truncamento',
      document: '22255588806',
      cns: '700000000000002',
    } as unknown as PatientEscort,
    {
      id: 3,
      name: '   ',
      document: '33366699907',
      cns: '700000000000003',
    } as unknown as PatientEscort,
  ];

  async function createComponent(
    dialogData: PatientEscortDialogData | null,
    afterClosedResult: unknown = undefined
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientEscortsComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientService, useValue: patientServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientEscortsComponent, {
        set: { template: '' },
      })
      .compileComponents();

    dialogOpenSpy = vi.spyOn(MatDialog.prototype, 'open').mockReturnValue({
      afterClosed: () => of(afterClosedResult),
    } as unknown as MatDialogRef<unknown>);

    fixture = TestBed.createComponent(PatientEscortsComponent);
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

    patientServiceMock = {
      getPatientEscorts: vi.fn().mockReturnValue(of(sampleEscorts)),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    await createComponent({ patient_care: { id: 25 } as unknown as PatientCare });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, carregar acompanhantes e mapear nomes/fullName corretamente', () => {
    expect(component).toBeTruthy();
    expect(component['isLoading']()).toBe(false);
    expect(component['masks']).toEqual({
      cpf: '000.000.000-00',
      cns: '000 0000 0000 0000',
    });
    expect(component['displayedColumns']).toEqual([
      'name',
      'document',
      'cns',
      'status',
      'actions',
    ]);
    expect(patientServiceMock.getPatientEscorts).toHaveBeenCalledWith(25);
    expect(component['dataSource'].data).toHaveLength(3);

    expect(component['dataSource'].data[0].name).toBe('Ana Clara');
    expect(component['dataSource'].data[0].fullName).toBe('Ana Clara');

    const longFormatted = component['dataSource'].data[1].name;
    expect(longFormatted).toContain(' ...');
    expect(component['dataSource'].data[1].fullName).toBe(
      'Nome Muito Longo de Acompanhante Para Testar Truncamento'
    );

    expect(component['dataSource'].data[2].name).toBe('Não informado');
    expect(component['dataSource'].data[2].fullName).toBe('Não informado');
  });

  it('não deve chamar getPatientEscorts quando patient_care.id estiver ausente', async () => {
    patientServiceMock.getPatientEscorts.mockClear();
    await createComponent(null);

    expect(patientServiceMock.getPatientEscorts).not.toHaveBeenCalled();
    expect(component['isLoading']()).toBe(false);
  });

  it('deve lidar com erro ao carregar acompanhantes exibindo mensagem e limpando dataSource', async () => {
    patientServiceMock.getPatientEscorts.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'Falha ao buscar acompanhantes.' } }))
    );

    await createComponent({ patient_care: { id: 25 } as unknown as PatientCare });

    expect(component['dataSource'].data).toEqual([]);
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Falha ao buscar acompanhantes.'
    );
    expect(component['isLoading']()).toBe(false);
  });

  it('deve usar mensagem padrão ao falhar carregamento sem message no erro e tratar resposta vazia', async () => {
    patientServiceMock.getPatientEscorts
      .mockReturnValueOnce(throwError(() => new Error('Erro de rede')))
      .mockReturnValueOnce(of(null as unknown as PatientEscort[]));

    await createComponent({ patient_care: { id: 25 } as unknown as PatientCare });
    expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
      'Erro ao carregar os acompanhantes do paciente.'
    );

    await createComponent({ patient_care: { id: 25 } as unknown as PatientCare });
    expect(component['dataSource'].data).toEqual([]);
  });

  describe('BroadcastChannel e ciclo de vida', () => {
    it('deve recarregar acompanhantes quando receber mensagem "update" no BroadcastChannel', () => {
      patientServiceMock.getPatientEscorts.mockClear();

      broadcastChannelMock.onmessage?.({ data: 'update' } as MessageEvent<string>);

      expect(patientServiceMock.getPatientEscorts).toHaveBeenCalledWith(25);
    });

    it('não deve recarregar quando mensagem do BroadcastChannel não for "update"', () => {
      patientServiceMock.getPatientEscorts.mockClear();

      broadcastChannelMock.onmessage?.({ data: 'outro-evento' } as MessageEvent<string>);

      expect(patientServiceMock.getPatientEscorts).not.toHaveBeenCalled();
    });

    it('deve fechar o BroadcastChannel ao destruir e ignorar erro caso close lance exceção', () => {
      fixture.destroy();
      expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);

      broadcastChannelMock.close.mockImplementationOnce(() => {
        throw new Error('Falha ao fechar canal');
      });

      expect(() => component.ngOnDestroy()).not.toThrow();
    });
  });

  describe('Ações e abertura de sub-dialogs', () => {
    it('deve abrir PatientEscortDetailComponent sem acionar refresh mesmo se fechar com true', async () => {
      await createComponent(baseDialogData, true);
      patientServiceMock.getPatientEscorts.mockClear();
      broadcastChannelMock.postMessage.mockClear();

      const row = component['dataSource'].data[2];
      component['patientEscortDetail'](row);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientEscortDetailComponent,
        expect.objectContaining({
          width: '800px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
          data: {
            patient_escort: expect.objectContaining({
              id: 3,
              name: '',
            }),
          },
        })
      );
      expect(patientServiceMock.getPatientEscorts).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir PatientEscortCreateComponent e atualizar lista e canal quando fechar com true', async () => {
      await createComponent(baseDialogData, true);
      patientServiceMock.getPatientEscorts.mockClear();
      broadcastChannelMock.postMessage.mockClear();

      component['patientEscortCreate']();

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientEscortCreateComponent,
        expect.objectContaining({
          data: { patient_care: baseDialogData.patient_care },
        })
      );
      expect(patientServiceMock.getPatientEscorts).toHaveBeenCalledWith(25);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('não deve atualizar lista quando sub-dialog fechar sem truthy result', async () => {
      await createComponent(baseDialogData, false);
      patientServiceMock.getPatientEscorts.mockClear();
      broadcastChannelMock.postMessage.mockClear();

      component['patientEscortCreate']();

      expect(patientServiceMock.getPatientEscorts).not.toHaveBeenCalled();
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
    });

    it('deve abrir PatientEscortUpdateComponent com dados do acompanhante', () => {
      const row = component['dataSource'].data[0];
      component['patientEscortUpdate'](row);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientEscortUpdateComponent,
        expect.objectContaining({
          data: {
            patient_care: expect.objectContaining({ id: 25 }),
            patient_escort: expect.objectContaining({ id: 1, name: 'Ana Clara' }),
          },
        })
      );
    });

    it('deve abrir PatientEscortDeleteComponent com largura 400px e atualizar ao fechar com true', async () => {
      await createComponent(baseDialogData, true);
      patientServiceMock.getPatientEscorts.mockClear();
      broadcastChannelMock.postMessage.mockClear();

      const row = component['dataSource'].data[0];
      component['patientEscortDelete'](row);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientEscortDeleteComponent,
        expect.objectContaining({
          width: '400px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
        })
      );
      expect(patientServiceMock.getPatientEscorts).toHaveBeenCalledWith(25);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
    });

    it('deve abrir PatientEscortRequirementComponent com largura 500px', () => {
      const row = component['dataSource'].data[0];
      component['patientEscortRequirement'](row);

      expect(dialogOpenSpy).toHaveBeenCalledWith(
        PatientEscortRequirementComponent,
        expect.objectContaining({
          width: '500px',
          height: 'auto',
          disableClose: true,
          autoFocus: false,
        })
      );
    });
  });
});