// src/app/tfd/components/patient-request-travels/patient-request-requirement/patient-request-requirement.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestRequirementComponent } from './patient-request-requirement.component';

interface PatientRequestRequirementDialogData {
  patient_request?: PatientRequest;
}

describe('PatientRequestRequirementComponent', () => {
  let component: PatientRequestRequirementComponent;
  let fixture: ComponentFixture<PatientRequestRequirementComponent>;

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

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente e mapear os requisitos quando todos estiverem atendidos', async () => {
    await createComponent({
      patient_request: {
        medical_status: true,
        social_status: true,
        travel_status: true,
      } as unknown as PatientRequest,
    });

    expect(component).toBeTruthy();
    expect(component['requirements']()).toEqual([
      { label: 'Parecer médico favorável', fulfilled: true },
      { label: 'Parecer social favorável', fulfilled: true },
      { label: 'Passagem válida cadastrada', fulfilled: true },
    ]);
  });

  it('deve avaliar status truthy/falsy corretamente em cada requisito', async () => {
    await createComponent({
      patient_request: {
        medical_status: 1,
        social_status: 0,
        travel_status: null,
      } as unknown as PatientRequest,
    });

    expect(component['requirements']()).toEqual([
      { label: 'Parecer médico favorável', fulfilled: true },
      { label: 'Parecer social favorável', fulfilled: false },
      { label: 'Passagem válida cadastrada', fulfilled: false },
    ]);
  });

  it('deve retornar lista vazia quando patient_request ou MAT_DIALOG_DATA for ausente', async () => {
    await createComponent({});
    expect(component['requirements']()).toEqual([]);

    await createComponent(null);
    expect(component['requirements']()).toEqual([]);
  });
});