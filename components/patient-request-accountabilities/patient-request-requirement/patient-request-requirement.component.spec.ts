// patient-request-requirement.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestRequirementComponent } from './patient-request-requirement.component';

interface PatientRequestRequirementDialogData {
  patient_request?: PatientRequest;
}

describe('PatientRequestRequirementComponent', () => {
  let component: PatientRequestRequirementComponent;
  let fixture: ComponentFixture<PatientRequestRequirementComponent>;

  const mockPatientRequest = {
    id: 77,
    accountability_status: true,
  } as unknown as PatientRequest;

  const baseDialogData: PatientRequestRequirementDialogData = {
    patient_request: mockPatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestRequirementDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestRequirementComponent],
        providers: [{ provide: MAT_DIALOG_DATA, useValue: dialogData }],
      })
      .overrideComponent(PatientRequestRequirementComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestRequirementComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await createComponent(baseDialogData);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente e expor os dados da solicitação', () => {
    expect(component).toBeTruthy();
    expect(component['data']).toEqual(baseDialogData);
    expect(component['rawData']()).toEqual(mockPatientRequest);
  });

  describe('requirements()', () => {
    it('deve marcar o requisito como cumprido quando accountability_status for true', () => {
      expect(component['requirements']()).toEqual([
        { label: 'Prestação de contas válida cadastrada', fulfilled: true },
      ]);
    });

    it.each([
      ['accountability_status = 1', 1],
      ['accountability_status = "1"', '1'],
    ])('deve marcar o requisito como cumprido quando %s', async (_label, value) => {
      await createComponent({
        patient_request: { id: 1, accountability_status: value } as unknown as PatientRequest,
      });

      expect(component['requirements']()).toEqual([
        { label: 'Prestação de contas válida cadastrada', fulfilled: true },
      ]);
    });

    it.each([
      ['accountability_status = false', { id: 1, accountability_status: false }],
      ['accountability_status = 0', { id: 1, accountability_status: 0 }],
      ['accountability_status = null', { id: 1, accountability_status: null }],
      ['accountability_status ausente', { id: 1 }],
    ])(
      'deve marcar o requisito como não cumprido quando %s',
      async (_label, patientRequest) => {
        await createComponent({ patient_request: patientRequest as unknown as PatientRequest });

        expect(component['requirements']()).toEqual([
          { label: 'Prestação de contas válida cadastrada', fulfilled: false },
        ]);
      }
    );

    it.each([
      ['dados sem patient_request', {}],
      ['patient_request nulo', { patient_request: null }],
      ['MAT_DIALOG_DATA nulo', null],
    ])('deve retornar lista vazia quando %s', async (_label, dialogData) => {
      await createComponent(dialogData as PatientRequestRequirementDialogData | null);

      expect(component['rawData']()).toBeNull();
      expect(component['requirements']()).toEqual([]);
    });
  });
});