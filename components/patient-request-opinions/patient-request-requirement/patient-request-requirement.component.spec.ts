import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestRequirementComponent,
  PatientRequestRequirementDialogData,
} from './patient-request-requirement.component';
import { PatientRequest } from '../../../models/patient-request.model';

describe('PatientRequestRequirementComponent', () => {
  let component: PatientRequestRequirementComponent;
  let fixture: ComponentFixture<PatientRequestRequirementComponent>;

  async function createComponent(
    dialogData: PatientRequestRequirementDialogData | null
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

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deve criar o componente e retornar lista vazia quando patient_request ou data forem nulos', async () => {
    await createComponent(null);
    expect(component).toBeTruthy();
    expect(component['requirements']()).toEqual([]);

    await createComponent({
      type: 'medical',
    });
    expect(component['requirements']()).toEqual([]);
  });

  it('deve avaliar requisito médico favorável para type "medical"', async () => {
    await createComponent({
      type: 'medical',
      patient_request: {
        id: 10,
        medical: true,
        medical_status: true,
      } as unknown as PatientRequest,
    });

    expect(component['requirements']()).toEqual([
      {
        label: 'Parecer médico favorável',
        fulfilled: true,
      },
    ]);

    await createComponent({
      type: 'medical',
      patient_request: {
        id: 10,
        medical: true,
        medical_status: false,
      } as unknown as PatientRequest,
    });

    expect(component['requirements']()).toEqual([
      {
        label: 'Parecer médico favorável',
        fulfilled: false,
      },
    ]);
  });

  it('deve avaliar requisito social favorável para type "social"', async () => {
    await createComponent({
      type: 'social',
      patient_request: {
        id: 11,
        social: true,
        social_status: true,
      } as unknown as PatientRequest,
    });

    expect(component['requirements']()).toEqual([
      {
        label: 'Parecer social favorável',
        fulfilled: true,
      },
    ]);

    await createComponent({
      type: 'social',
      patient_request: {
        id: 11,
        social: false,
        social_status: true,
      } as unknown as PatientRequest,
    });

    expect(component['requirements']()).toEqual([
      {
        label: 'Parecer social favorável',
        fulfilled: false,
      },
    ]);
  });

  it('deve retornar lista vazia quando type não corresponder a medical ou social', async () => {
    await createComponent({
      type: undefined,
      patient_request: {
        id: 12,
        medical: true,
        medical_status: true,
        social: true,
        social_status: true,
      } as unknown as PatientRequest,
    });

    expect(component['requirements']()).toEqual([]);
  });
});