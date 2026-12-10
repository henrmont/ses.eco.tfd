// src/app/tfd/components/patient-request-opinions/patient-request-requirement/patient-request-requirement.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PatientRequest } from '../../../models/patient-request.model';
import { OpinionAreaType } from '../../../services/patient-request-opinion.service';
import { PatientRequestRequirementComponent } from './patient-request-requirement.component';

type PatientRequestRequirementDialogData = {
  patient_request?: PatientRequest;
  type?: OpinionAreaType;
};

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

  it('deve criar o componente e retornar lista vazia quando data, patient_request ou type válido estiverem ausentes', async () => {
    expect(component).toBeTruthy();
    expect(component['requirements']()).toEqual([]);

    await createComponent({ type: 'medical' });
    expect(component['requirements']()).toEqual([]);

    await createComponent({
      patient_request: { id: 1 } as PatientRequest,
    });
    expect(component['requirements']()).toEqual([]);

    await createComponent({
      type: 'unknown' as OpinionAreaType,
      patient_request: { id: 1 } as PatientRequest,
    });
    expect(component['requirements']()).toEqual([]);
  });

  describe('Área médica (medical)', () => {
    it('deve avaliar fulfilled como true apenas quando medical e medical_status forem truthy', async () => {
      await createComponent({
        type: 'medical',
        patient_request: {
          id: 10,
          medical: true,
          medical_status: true,
        } as unknown as PatientRequest,
      });
      expect(component['requirements']()).toEqual([
        { label: 'Parecer médico favorável', fulfilled: true },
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
        { label: 'Parecer médico favorável', fulfilled: false },
      ]);

      await createComponent({
        type: 'medical',
        patient_request: {
          id: 10,
          medical: false,
          medical_status: true,
        } as unknown as PatientRequest,
      });
      expect(component['requirements']()).toEqual([
        { label: 'Parecer médico favorável', fulfilled: false },
      ]);

      await createComponent({
        type: 'medical',
        patient_request: { id: 10 } as PatientRequest,
      });
      expect(component['requirements']()).toEqual([
        { label: 'Parecer médico favorável', fulfilled: false },
      ]);
    });
  });

  describe('Área social (social)', () => {
    it('deve avaliar fulfilled como true apenas quando social e social_status forem truthy', async () => {
      await createComponent({
        type: 'social',
        patient_request: {
          id: 20,
          social: true,
          social_status: true,
        } as unknown as PatientRequest,
      });
      expect(component['requirements']()).toEqual([
        { label: 'Parecer social favorável', fulfilled: true },
      ]);

      await createComponent({
        type: 'social',
        patient_request: {
          id: 20,
          social: true,
          social_status: false,
        } as unknown as PatientRequest,
      });
      expect(component['requirements']()).toEqual([
        { label: 'Parecer social favorável', fulfilled: false },
      ]);

      await createComponent({
        type: 'social',
        patient_request: {
          id: 20,
          social: false,
          social_status: true,
        } as unknown as PatientRequest,
      });
      expect(component['requirements']()).toEqual([
        { label: 'Parecer social favorável', fulfilled: false },
      ]);
    });
  });
});