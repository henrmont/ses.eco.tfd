// src/app/tfd/components/patient-request-accountabilities/patient-request-accountability-requirement/patient-request-accountability-requirement.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PatientRequestAccountability } from '../../../models/patient-request-accountability.model';
import { PatientRequestAccountabilityRequirementComponent } from './patient-request-accountability-requirement.component';

interface PatientRequestAccountabilityRequirementDialogData {
  accountability?: PatientRequestAccountability;
}

describe('PatientRequestAccountabilityRequirementComponent', () => {
  let component: PatientRequestAccountabilityRequirementComponent;
  let fixture: ComponentFixture<PatientRequestAccountabilityRequirementComponent>;

  const mockAccountability = {
    id: 88,
    name: 'Prestação Janeiro',
    accountability_dailies: [{ id: 1 }, { id: 2 }],
  } as unknown as PatientRequestAccountability;

  const baseDialogData: PatientRequestAccountabilityRequirementDialogData = {
    accountability: mockAccountability,
  };

  async function createComponent(
    dialogData: PatientRequestAccountabilityRequirementDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestAccountabilityRequirementComponent],
        providers: [{ provide: MAT_DIALOG_DATA, useValue: dialogData }],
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
    await createComponent(baseDialogData);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente e expor os dados da prestação de contas', () => {
    expect(component).toBeTruthy();
    expect(component['data']).toEqual(baseDialogData);
    expect(component['rawData']()).toEqual(mockAccountability);
  });

  describe('requirements()', () => {
    it('deve marcar o requisito de diárias como cumprido quando houver diárias cadastradas', () => {
      expect(component['requirements']()).toEqual([
        { label: 'Diárias cadastradas', fulfilled: true },
      ]);
    });

    it.each([
      ['accountability_dailies vazio', { id: 1, accountability_dailies: [] }],
      ['accountability_dailies ausente', { id: 1 }],
      ['accountability_dailies nulo', { id: 1, accountability_dailies: null }],
      ['accountability_dailies não é array', { id: 1, accountability_dailies: { id: 1 } }],
    ])(
      'deve marcar o requisito de diárias como não cumprido quando %s',
      async (_label, accountability) => {
        await createComponent({
          accountability: accountability as unknown as PatientRequestAccountability,
        });

        expect(component['requirements']()).toEqual([
          { label: 'Diárias cadastradas', fulfilled: false },
        ]);
      }
    );

    it.each([
      ['dados sem accountability', {}],
      ['accountability nula', { accountability: null }],
      ['MAT_DIALOG_DATA nulo', null],
    ])('deve retornar lista vazia quando %s', async (_label, dialogData) => {
      await createComponent(
        dialogData as PatientRequestAccountabilityRequirementDialogData | null
      );

      expect(component['rawData']()).toBeNull();
      expect(component['requirements']()).toEqual([]);
    });
  });
});