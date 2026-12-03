// src/app/tfd/components/patient-request-travels/patient-request-requirement/patient-request-requirement.component.spec.ts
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
      medical_status: true,
      social_status: false,
      travel_status: true,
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

  it('deve criar o componente e mapear os requisitos corretamente', () => {
    expect(component).toBeTruthy();
    expect(component['requirements']()).toEqual([
      { label: 'Parecer médico favorável', fulfilled: true },
      { label: 'Parecer social favorável', fulfilled: false },
      { label: 'Passagem válida cadastrada', fulfilled: true },
    ]);
  });

  it('deve retornar lista vazia em requirements quando patient_request ou data estiverem ausentes', async () => {
    await createComponent({});
    expect(component['requirements']()).toEqual([]);

    await createComponent(null);
    expect(component['requirements']()).toEqual([]);
  });

  it('deve converter valores truthy e falsy dos status em booleano', async () => {
    await createComponent({
      patient_request: {
        medical_status: 0,
        social_status: 1,
        travel_status: null,
      } as unknown as PatientRequest,
    });

    expect(component['requirements']()).toEqual([
      { label: 'Parecer médico favorável', fulfilled: false },
      { label: 'Parecer social favorável', fulfilled: true },
      { label: 'Passagem válida cadastrada', fulfilled: false },
    ]);
  });
});