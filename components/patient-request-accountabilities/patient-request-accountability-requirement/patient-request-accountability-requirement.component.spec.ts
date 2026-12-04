// src/app/tfd/components/patient-request-accountabilities/patient-request-accountability-requirement/patient-request-accountability-requirement.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestAccountabilityRequirementComponent,
  PatientRequestAccountabilityRequirementDialogData,
} from './patient-request-accountability-requirement.component';
import { PatientRequestAccountability } from '../../../models/patient-request-accountability.model';

describe('PatientRequestAccountabilityRequirementComponent', () => {
  let component: PatientRequestAccountabilityRequirementComponent;
  let fixture: ComponentFixture<PatientRequestAccountabilityRequirementComponent>;

  const baseDialogData: PatientRequestAccountabilityRequirementDialogData = {
    accountability: {
      id: 88,
      accountability_dailies: [{ id: 1 }],
    } as unknown as PatientRequestAccountability,
  };

  async function createComponent(
    dialogData: PatientRequestAccountabilityRequirementDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestAccountabilityRequirementComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestAccountabilityRequirementComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestAccountabilityRequirementComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await createComponent();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deve criar o componente e marcar "Diárias cadastradas" como fulfilled quando houver diárias', () => {
    expect(component).toBeTruthy();
    expect(component['requirements']()).toEqual([
      {
        label: 'Diárias cadastradas',
        fulfilled: true,
      },
    ]);
  });

  it('deve marcar "Diárias cadastradas" como false quando accountability_dailies estiver vazio ou ausente', async () => {
    await createComponent({
      accountability: {
        id: 89,
        accountability_dailies: [],
      } as unknown as PatientRequestAccountability,
    });

    expect(component['requirements']()).toEqual([
      {
        label: 'Diárias cadastradas',
        fulfilled: false,
      },
    ]);

    await createComponent({
      accountability: {
        id: 90,
      } as unknown as PatientRequestAccountability,
    });

    expect(component['requirements']()).toEqual([
      {
        label: 'Diárias cadastradas',
        fulfilled: false,
      },
    ]);
  });

  it('deve retornar lista vazia de requisitos quando accountability ou MAT_DIALOG_DATA estiver ausente', async () => {
    await createComponent({});
    expect(component['requirements']()).toEqual([]);

    await createComponent(null);
    expect(component['requirements']()).toEqual([]);
  });
});