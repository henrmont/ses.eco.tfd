// src/app/tfd/components/patient-request-accountabilities/patient-request-accountability-detail/patient-request-accountability-detail.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestAccountabilityDetailComponent,
  PatientRequestAccountabilityDetailDialogData,
} from './patient-request-accountability-detail.component';
import { PatientRequestAccountability } from '../../../models/patient-request-accountability.model';

describe('PatientRequestAccountabilityDetailComponent', () => {
  let component: PatientRequestAccountabilityDetailComponent;
  let fixture: ComponentFixture<PatientRequestAccountabilityDetailComponent>;

  const sampleAccountability: PatientRequestAccountability = {
    id: 88,
    name: 'Prestação Principal',
    total_dailies: 450,
  } as unknown as PatientRequestAccountability;

  const baseDialogData: PatientRequestAccountabilityDetailDialogData = {
    accountability: sampleAccountability,
  };

  async function createComponent(
    dialogData: PatientRequestAccountabilityDetailDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestAccountabilityDetailComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestAccountabilityDetailComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestAccountabilityDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await createComponent();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deve criar o componente e expor accountability computada a partir de MAT_DIALOG_DATA', async () => {
    expect(component).toBeTruthy();
    expect(component['accountability']()).toEqual(sampleAccountability);

    await createComponent({});
    expect(component['accountability']()).toBeNull();

    await createComponent(null);
    expect(component['accountability']()).toBeNull();
  });
});