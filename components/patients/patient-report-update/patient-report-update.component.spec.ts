// src/app/tfd/components/patients/patient-report-update/patient-report-update.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { Specialty } from '../../../enums/specialties';
import { PatientCare } from '../../../models/patient-care.model';
import { PatientReport } from '../../../models/patient-report.model';
import { PatientService } from '../../../services/patient.service';
import { PatientReportUpdateComponent } from './patient-report-update.component';

type PatientReportUpdateDialogData = {
  patient_care?: PatientCare;
  patient_report?: PatientReport;
};

type CidOption = {
  id?: number;
  code?: string;
  name?: string;
};

type SpecialtyOption = {
  key: string;
  label: string;
};

class MockBroadcastChannel {
  postMessage = vi.fn();
  close = vi.fn();
}

describe('PatientReportUpdateComponent', () => {
  let component: PatientReportUpdateComponent;
  let fixture: ComponentFixture<PatientReportUpdateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientServiceMock: {
    getCids: ReturnType<typeof vi.fn>;
    updatePatientReport: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const specialtyKeys = Object.keys(Specialty) as Array<keyof typeof Specialty>;
  const firstSpecialtyKey = specialtyKeys[0];
  const secondSpecialtyKey = specialtyKeys[1] ?? specialtyKeys[0];

  const sampleCids: CidOption[] = [
    { id: 10, code: 'I10', name: 'Hipertensão essencial' },
    { id: 20, code: 'E11', name: 'Diabetes mellitus tipo 2' },
    { id: 30, code: 'J45', name: 'Asma' },
  ];

  const sampleReport: PatientReport = {
    id: 88,
    protocol: 'PROT-2026-88',
    specialty: firstSpecialtyKey,
    cid_id: 10,
    cid: { id: 10, code: 'I10', name: 'Hipertensão essencial' },
    lawsuit: true,
    diagnosis: 'Diagnóstico inicial',
  } as unknown as PatientReport;

  async function createComponent(
    dialogData: PatientReportUpdateDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientReportUpdateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientService, useValue: patientServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientReportUpdateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientReportUpdateComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function fillValidForm(): void {
    const selectedSpecialty: SpecialtyOption = {
      key: secondSpecialtyKey,
      label: Specialty[secondSpecialtyKey],
    };
    const secondCid = sampleCids[1];

    component['reportForm'].patchValue({
      protocol: '  PROT-2026-99  ',
      lawsuit: false,
      diagnosis: '  Diagnóstico atualizado  ',
    });

    component['reportForm'].controls.specialty_search.setValue(selectedSpecialty);
    component['onSpecialtySelected'](selectedSpecialty);

    component['reportForm'].controls.cid_search.setValue(secondCid);
    component['onCidSelected'](secondCid);
    component['reportForm'].controls.cid_search.markAsDirty();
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
      getCids: vi.fn().mockReturnValue(of(sampleCids)),
      updatePatientReport: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent({
      patient_care: { id: 55 } as unknown as PatientCare,
      patient_report: { ...sampleReport },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, popular formulário com dados do laudo, carregar CIDs e abrir BroadcastChannel', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['cidLoading']()).toBe(false);
    expect(component['isFormPristine']()).toBe(true);
    expect(component['isFormInvalidOrPending']).toBe(false);
    expect(patientServiceMock.getCids).toHaveBeenCalledWith(55);
    expect(component['reportForm'].controls.protocol.value).toBe('PROT-2026-88');
    expect(component['reportForm'].controls.specialty.value).toBe(firstSpecialtyKey);
    expect(component['reportForm'].controls.cid_id.value).toBe(10);
    expect(component['reportForm'].controls.lawsuit.value).toBe(true);
    expect(component['reportForm'].controls.diagnosis.value).toBe('Diagnóstico inicial');
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patients-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('População inicial e sincronização de CIDs', () => {
    it('deve lidar com patient_report ausente na população inicial e no syncCidSelection', async () => {
      await createComponent({
        patient_care: { id: 55 } as unknown as PatientCare,
      });

      expect(component['reportForm'].controls.protocol.value).toBe('');
      expect(component['reportForm'].controls.specialty.value).toBeNull();
      expect(component['reportForm'].controls.cid_id.value).toBeNull();
      expect(component['filteredCidOptions']()).toHaveLength(3);
    });

    it('não deve chamar getCids quando patientCareId estiver ausente', async () => {
      patientServiceMock.getCids.mockClear();
      await createComponent(null);

      expect(patientServiceMock.getCids).not.toHaveBeenCalled();
      expect(component['filteredCidOptions']()).toEqual([]);
    });

    it('deve limpar opções de CID e finalizar loading quando getCids falhar ou retornar vazio', async () => {
      patientServiceMock.getCids
        .mockReturnValueOnce(throwError(() => new Error('Erro CID')))
        .mockReturnValueOnce(of(null as unknown as CidOption[]));

      await createComponent({
        patient_care: { id: 55 } as unknown as PatientCare,
        patient_report: { id: 88 } as unknown as PatientReport,
      });
      expect(component['filteredCidOptions']()).toEqual([]);
      expect(component['cidLoading']()).toBe(false);

      await createComponent({
        patient_care: { id: 55 } as unknown as PatientCare,
        patient_report: {
          id: 88,
          cid: { id: 99, code: 'R99', name: 'R99' },
        } as unknown as PatientReport,
      });
      expect(component['filteredCidOptions']()).toEqual([]);
    });
  });

  describe('Display, seleção, filtros e limpeza de autocomplete', () => {
    it('deve formatar labels corretamente em displayCid e displaySpecialty', () => {
      expect(component['displayCid'](null)).toBe('');
      expect(component['displayCid']('E11')).toBe('E11');
      expect(component['displayCid']({ code: 'E11', name: 'Diabetes' })).toBe('E11 - Diabetes');
      expect(component['displayCid']({ code: 'E11' })).toBe('E11');
      expect(component['displayCid']({})).toBe('');

      expect(component['displaySpecialty'](null)).toBe('');
      expect(component['displaySpecialty']('Cardiologia')).toBe('Cardiologia');
      expect(component['displaySpecialty']({ key: 'CARD', label: 'Cardiologia' })).toBe(
        'Cardiologia'
      );
      expect(component['displaySpecialty']({ key: 'CARD', label: '' })).toBe('');
    });

    it('deve filtrar opções de CID e especialidade por termo textual e por objeto', () => {
      component['reportForm'].controls.cid_search.setValue('Asma');
      expect(component['filteredCidOptions']()).toEqual([
        { id: 30, code: 'J45', name: 'Asma' },
      ]);

      component['reportForm'].controls.cid_search.setValue({
        code: 'Asma',
      });
      expect(component['filteredCidOptions']()).toEqual([
        { id: 30, code: 'J45', name: 'Asma' },
      ]);

      const spec: SpecialtyOption = {
        key: firstSpecialtyKey,
        label: Specialty[firstSpecialtyKey],
      };
      component['reportForm'].controls.specialty_search.setValue(spec.label);
      expect(component['filteredSpecialtyOptions']().length).toBeGreaterThan(0);

      component['reportForm'].controls.specialty_search.setValue(spec);
      expect(component['filteredSpecialtyOptions']().length).toBeGreaterThan(0);
    });

    it('deve marcar invalidSelection ao digitar texto livre e limpar ao selecionar opção válida', () => {
      const validSpecialty: SpecialtyOption = {
        key: firstSpecialtyKey,
        label: Specialty[firstSpecialtyKey],
      };

      component['reportForm'].controls.cid_search.setValue('cid-invalido');
      expect(component['reportForm'].controls.cid_id.value).toBeNull();
      expect(
        component['reportForm'].controls.cid_search.errors?.['invalidSelection']
      ).toBe(true);

      component['onCidSelected']({ id: 20, code: 'E11', name: 'Diabetes mellitus tipo 2' });
      expect(component['reportForm'].controls.cid_id.value).toBe(20);
      expect(component['reportForm'].controls.cid_id.dirty).toBe(true);
      expect(component['reportForm'].controls.cid_search.errors).toBeNull();

      component['reportForm'].controls.specialty_search.setValue('especialidade-invalida');
      expect(component['reportForm'].controls.specialty.value).toBeNull();
      expect(
        component['reportForm'].controls.specialty_search.errors?.['invalidSelection']
      ).toBe(true);

      component['onSpecialtySelected'](validSpecialty);
      expect(component['reportForm'].controls.specialty.value).toBe(validSpecialty.key);
      expect(component['reportForm'].controls.specialty.dirty).toBe(true);
      expect(component['reportForm'].controls.specialty_search.errors).toBeNull();
    });
  });

  describe('Atualização do laudo (onSubmit)', () => {
    it('deve exibir mensagem de erro e não chamar serviço quando patientCareId ou patientReportId estiver ausente', async () => {
      await createComponent({
        patient_care: { id: 55 } as unknown as PatientCare,
      });
      component['onSubmit']();

      await createComponent({
        patient_report: { id: 88 } as unknown as PatientReport,
      });
      component['onSubmit']();

      await createComponent(null);
      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledTimes(3);
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificadores do atendimento ou laudo inválidos.'
      );
      expect(patientServiceMock.updatePatientReport).not.toHaveBeenCalled();
    });

    it('não deve chamar serviço e deve marcar controles como touched quando formulário for inválido', () => {
      component['reportForm'].controls.protocol.setValue('');
      component['onSubmit']();

      expect(patientServiceMock.updatePatientReport).not.toHaveBeenCalled();
      expect(component['reportForm'].touched).toBe(true);
      expect(component['isFormInvalidOrPending']).toBe(true);
    });

    it('não deve enviar quando formulário parecer válido mas specialty ou cid_id estiver ausente', () => {
      fillValidForm();
      component['reportForm'].controls.specialty.clearValidators();
      component['reportForm'].controls.specialty.setValue(null);
      component['reportForm'].controls.specialty.updateValueAndValidity();

      component['onSubmit']();

      expect(patientServiceMock.updatePatientReport).not.toHaveBeenCalled();
      expect(component['reportForm'].touched).toBe(true);
    });

    it('deve atualizar laudo com sucesso, notificar BroadcastChannel, exibir mensagem e fechar dialog com true', () => {
      fillValidForm();
      patientServiceMock.updatePatientReport.mockReturnValue(
        of({ message: 'Laudo salvo na atualização!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientServiceMock.updatePatientReport).toHaveBeenCalledWith(55, 88, {
        protocol: 'PROT-2026-99',
        specialty: secondSpecialtyKey,
        cid_id: 20,
        lawsuit: false,
        diagnosis: 'Diagnóstico atualizado',
      } as unknown as PatientReport);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Laudo salvo na atualização!'
      );
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', () => {
      fillValidForm();
      patientServiceMock.updatePatientReport.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Laudo atualizado com sucesso!'
      );
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend e reverter isSubmitting', () => {
      fillValidForm();
      patientServiceMock.updatePatientReport.mockReturnValue(
        throwError(() => ({ error: { message: 'Conflito ao atualizar laudo.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Conflito ao atualizar laudo.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de fallback quando erro não trouxer message', () => {
      fillValidForm();
      patientServiceMock.updatePatientReport.mockReturnValue(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao atualizar o laudo médico.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});