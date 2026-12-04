// src/app/tfd/components/patient-request-accountabilities/patient-request-requirement/patient-request-requirement.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestRequirementComponent,
  PatientRequestRequirementDialogData,
} from './patient-request-requirement.component';
import { PatientRequest } from '../../../models/patient-request.model';

describe('PatientRequestRequirementComponent', () => {
  let component: PatientRequestRequirementComponent;
  let fixture: ComponentFixture<PatientRequestRequirementComponent>;

  const baseDialogData: PatientRequestRequirementDialogData = {
    patient_request: {
      id: 55,
      accountability_status: 'valid',
    } as unknown as PatientRequest,
  };

  async function createComponent(
    dialogData: PatientRequestRequirementDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestRequirementComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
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
    await createComponent();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deve criar o componente e marcar "Prestação de contas válida cadastrada" como fulfilled quando houver accountability_status', () => {
    expect(component).toBeTruthy();
    expect(component['requirements']()).toEqual([
      {
        label: 'Prestação de contas válida cadastrada',
        fulfilled: true,
      },
    ]);
  });

  it('deve marcar "Prestação de contas válida cadastrada" como false quando accountability_status estiver vazio ou ausente', async () => {
    await createComponent({
      patient_request: {
        id: 56,
        accountability_status: null,
      } as unknown as PatientRequest,
    });

    expect(component['requirements']()).toEqual([
      {
        label: 'Prestação de contas válida cadastrada',
        fulfilled: false,
      },
    ]);

    await createComponent({
      patient_request: {
        id: 57,
      } as unknown as PatientRequest,
    });

    expect(component['requirements']()).toEqual([
      {
        label: 'Prestação de contas válida cadastrada',
        fulfilled: false,
      },
    ]);
  });

  it('deve retornar lista vazia de requisitos quando patient_request ou MAT_DIALOG_DATA estiver ausente', async () => {
    await createComponent({});
    expect(component['requirements']()).toEqual([]);

    await createComponent(null);
    expect(component['requirements']()).toEqual([]);
  });
});