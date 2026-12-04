// src/app/tfd/components/patient-request-cost-assistances/patient-request-requirement/patient-request-requirement.component.spec.ts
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

  async function createComponent(
    dialogData: PatientRequestRequirementDialogData | null = null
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

  it('deve criar o componente e retornar lista vazia quando MAT_DIALOG_DATA ou patient_request forem nulos', async () => {
    expect(component).toBeTruthy();
    expect(component['requirements']()).toEqual([]);

    await createComponent({});
    expect(component['requirements']()).toEqual([]);

    await createComponent({ patient_request: undefined });
    expect(component['requirements']()).toEqual([]);
  });

  it('deve mapear os 4 requisitos com fulfilled=true quando todos os status forem verdadeiros', async () => {
    await createComponent({
      patient_request: {
        medical_status: true,
        social_status: true,
        travel_status: true,
        cost_assistance_status: true,
      } as unknown as PatientRequest,
    });

    expect(component['requirements']()).toEqual([
      { label: 'Parecer médico favorável', fulfilled: true },
      { label: 'Parecer social favorável', fulfilled: true },
      { label: 'Passagem válida cadastrada', fulfilled: true },
      { label: 'Ajuda de custo válida cadastrada', fulfilled: true },
    ]);
  });

  it('deve avaliar corretamente estados mistos e valores falsy/truthy nos status dos requisitos', async () => {
    await createComponent({
      patient_request: {
        medical_status: false,
        social_status: true,
        travel_status: null,
        cost_assistance_status: undefined,
      } as unknown as PatientRequest,
    });

    expect(component['requirements']()).toEqual([
      { label: 'Parecer médico favorável', fulfilled: false },
      { label: 'Parecer social favorável', fulfilled: true },
      { label: 'Passagem válida cadastrada', fulfilled: false },
      { label: 'Ajuda de custo válida cadastrada', fulfilled: false },
    ]);
  });
});