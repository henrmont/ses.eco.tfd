// src/app/tfd/components/patients/patient-report-create/patient-report-create.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageService } from '../../../../core/services/message.service';
import { PatientCare } from '../../../models/patient-care.model';
import { PatientReport } from '../../../models/patient-report.model';
import { PatientService } from '../../../services/patient.service';
import { PatientReportCreateComponent } from './patient-report-create.component';

type PatientReportCreateDialogData = {
  patient_care?: PatientCare;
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

describe('PatientReportCreateComponent', () => {
  let component: PatientReportCreateComponent;
  let fixture: ComponentFixture<PatientReportCreateComponent>;

  let broadcastChannelMock: MockBroadcastChannel;
  let patientServiceMock: {
    getCids: ReturnType<typeof vi.fn>;
    createPatientReport: ReturnType<typeof vi.fn>;
  };
  let messageServiceMock: {
    showMessage: ReturnType<typeof vi.fn>;
  };
  let dialogRefMock: {
    close: ReturnType<typeof vi.fn>;
  };

  const sampleCids: CidOption[] = [
    { id: 1, code: 'I10', name: 'Hipertensão essencial' },
    { id: 2, code: 'E11', name: 'Diabetes mellitus tipo 2' },
    { id: 3, code: 'J45', name: 'Asma' },
  ];

  async function createComponent(
    dialogData: PatientReportCreateDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientReportCreateComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: PatientService, useValue: patientServiceMock },
          { provide: MessageService, useValue: messageServiceMock },
          { provide: MatDialogRef, useValue: dialogRefMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientReportCreateComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientReportCreateComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function fillValidForm(): void {
    const firstSpecialty = component['filteredSpecialtyOptions']()[0] as SpecialtyOption;
    const firstCid = sampleCids[0];

    component['reportForm'].patchValue({
      protocol: '  PROT-2026-001  ',
      lawsuit: true,
      diagnosis: '  Diagnóstico clínico detalhado  ',
    });

    component['reportForm'].controls.specialty_search.setValue(firstSpecialty);
    component['onSpecialtySelected'](firstSpecialty);

    component['reportForm'].controls.cid_search.setValue(firstCid);
    component['onCidSelected'](firstCid);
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
      createPatientReport: vi.fn(),
    };

    messageServiceMock = {
      showMessage: vi.fn(),
    };

    dialogRefMock = {
      close: vi.fn(),
    };

    await createComponent({
      patient_care: { id: 33 } as unknown as PatientCare,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, inicializar formulário, carregar CIDs e abrir BroadcastChannel', () => {
    expect(component).toBeTruthy();
    expect(component['isSubmitting']()).toBe(false);
    expect(component['cidLoading']()).toBe(false);
    expect(component['reportForm']).toBeDefined();
    expect(patientServiceMock.getCids).toHaveBeenCalledWith(33);
    expect(component['filteredCidOptions']()).toHaveLength(3);
    expect(component['filteredSpecialtyOptions']().length).toBeGreaterThan(0);
    expect(BroadcastChannel).toHaveBeenCalledWith('tfd-patients-channel');
  });

  it('deve fechar o BroadcastChannel ao destruir o componente', () => {
    fixture.destroy();

    expect(broadcastChannelMock.close).toHaveBeenCalledTimes(1);
  });

  describe('Carregamento de CIDs (fetchCids)', () => {
    it('não deve chamar getCids quando patientCareId estiver ausente', async () => {
      patientServiceMock.getCids.mockClear();
      await createComponent(null);

      expect(patientServiceMock.getCids).not.toHaveBeenCalled();
      expect(component['filteredCidOptions']()).toEqual([]);
    });

    it('deve limpar opções de CID e finalizar loading quando getCids falhar ou retornar vazio', async () => {
      patientServiceMock.getCids
        .mockReturnValueOnce(throwError(() => new Error('Falha CID')))
        .mockReturnValueOnce(of(null as unknown as CidOption[]));

      await createComponent({ patient_care: { id: 33 } as unknown as PatientCare });
      expect(component['filteredCidOptions']()).toEqual([]);
      expect(component['cidLoading']()).toBe(false);

      await createComponent({ patient_care: { id: 33 } as unknown as PatientCare });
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
      component['reportForm'].controls.cid_search.setValue('Diabetes');
      expect(component['filteredCidOptions']()).toEqual([
        { id: 2, code: 'E11', name: 'Diabetes mellitus tipo 2' },
      ]);

      component['reportForm'].controls.cid_search.setValue({
        code: 'Diabetes mellitus tipo 2',
      });
      expect(component['filteredCidOptions']()).toEqual([
        { id: 2, code: 'E11', name: 'Diabetes mellitus tipo 2' },
      ]);

      const spec = component['filteredSpecialtyOptions']()[0];
      component['reportForm'].controls.specialty_search.setValue(spec.label);
      expect(component['filteredSpecialtyOptions']().length).toBeGreaterThan(0);

      component['reportForm'].controls.specialty_search.setValue(spec);
      expect(component['filteredSpecialtyOptions']().length).toBeGreaterThan(0);
    });

    it('deve marcar invalidSelection ao digitar texto livre e limpar ao selecionar opção válida', () => {
      const validSpecialty = component['filteredSpecialtyOptions']()[0];

      component['reportForm'].controls.cid_search.setValue('texto-invalido');
      expect(component['reportForm'].controls.cid_id.value).toBeNull();
      expect(
        component['reportForm'].controls.cid_search.errors?.['invalidSelection']
      ).toBe(true);

      component['onCidSelected']({ id: 1, code: 'I10', name: 'Hipertensão essencial' });
      expect(component['reportForm'].controls.cid_id.value).toBe(1);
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

  describe('Envio do formulário (onSubmit)', () => {
    it('deve exibir mensagem de erro e não chamar serviço quando patientCareId estiver ausente', async () => {
      await createComponent(null);

      component['onSubmit']();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Identificador do atendimento do paciente inválido.'
      );
      expect(patientServiceMock.createPatientReport).not.toHaveBeenCalled();
    });

    it('não deve chamar serviço e deve marcar controles como touched quando formulário for inválido', () => {
      component['onSubmit']();

      expect(patientServiceMock.createPatientReport).not.toHaveBeenCalled();
      expect(component['reportForm'].touched).toBe(true);
      expect(component['isFormInvalidOrPending']).toBe(true);
    });

    it('não deve enviar quando formulário parecer válido mas specialty ou cid_id estiver ausente', () => {
      fillValidForm();
      component['reportForm'].controls.cid_id.clearValidators();
      component['reportForm'].controls.cid_id.setValue(null);
      component['reportForm'].controls.cid_id.updateValueAndValidity();

      component['onSubmit']();

      expect(patientServiceMock.createPatientReport).not.toHaveBeenCalled();
      expect(component['reportForm'].touched).toBe(true);
    });

    it('deve criar laudo com sucesso, notificar BroadcastChannel, exibir mensagem e fechar dialog com true', () => {
      fillValidForm();
      const expectedSpecialtyKey = component['reportForm'].controls.specialty.value;
      patientServiceMock.createPatientReport.mockReturnValue(
        of({ message: 'Laudo salvo com sucesso!' })
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(patientServiceMock.createPatientReport).toHaveBeenCalledWith(33, {
        protocol: 'PROT-2026-001',
        specialty: expectedSpecialtyKey,
        cid_id: 1,
        lawsuit: true,
        diagnosis: 'Diagnóstico clínico detalhado',
      } as unknown as PatientReport);
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Laudo salvo com sucesso!');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve usar mensagem padrão de sucesso quando resposta não trouxer message', () => {
      fillValidForm();
      patientServiceMock.createPatientReport.mockReturnValue(of({}));

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Laudo criado com sucesso!');
      expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith('update');
      expect(dialogRefMock.close).toHaveBeenCalledWith(true);
    });

    it('deve exibir mensagem de erro do backend e reverter isSubmitting', () => {
      fillValidForm();
      patientServiceMock.createPatientReport.mockReturnValue(
        throwError(() => ({ error: { message: 'Protocolo já existente.' } }))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith('Protocolo já existente.');
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });

    it('deve exibir mensagem de fallback quando erro não trouxer message', () => {
      fillValidForm();
      patientServiceMock.createPatientReport.mockReturnValue(
        throwError(() => new Error('Erro de rede'))
      );

      component['onSubmit']();
      fixture.detectChanges();

      expect(messageServiceMock.showMessage).toHaveBeenCalledWith(
        'Erro ao salvar o laudo médico.'
      );
      expect(broadcastChannelMock.postMessage).not.toHaveBeenCalled();
      expect(dialogRefMock.close).not.toHaveBeenCalled();
      expect(component['isSubmitting']()).toBe(false);
    });
  });
});