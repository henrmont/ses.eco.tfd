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

  const LABELS = {
    medical: 'Parecer médico favorável',
    social: 'Parecer social favorável',
    travel: 'Passagem válida cadastrada',
    costAssistance: 'Ajuda de custo válida cadastrada',
  } as const;

  const STATUS_FIELDS = {
    medical: 'medical_status',
    social: 'social_status',
    travel: 'travel_status',
    costAssistance: 'cost_assistance_status',
  } as const;

  const completeRequest = {
    id: 77,
    medical_status: true,
    social_status: true,
    travel_status: true,
    cost_assistance_status: true,
  };

  const baseDialogData: PatientRequestRequirementDialogData = {
    patient_request: completeRequest as unknown as PatientRequest,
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

  /** Cria o componente com a solicitação completa sobrescrita pelos campos informados. */
  async function createWithOverrides(overrides: Record<string, unknown>): Promise<void> {
    await createComponent({
      patient_request: { ...completeRequest, ...overrides } as unknown as PatientRequest,
    });
  }

  /** Retorna o status `fulfilled` do requisito com o rótulo informado. */
  function fulfilledOf(label: string): boolean | undefined {
    return component['requirements']().find((item) => item.label === label)?.fulfilled;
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
    expect(component['patientRequest']()).toEqual(completeRequest);
  });

  describe('requirements()', () => {
    it('deve marcar todos os requisitos como cumpridos, na ordem esperada, quando todos os status forem verdadeiros', () => {
      expect(component['requirements']()).toEqual([
        { label: LABELS.medical, fulfilled: true },
        { label: LABELS.social, fulfilled: true },
        { label: LABELS.travel, fulfilled: true },
        { label: LABELS.costAssistance, fulfilled: true },
      ]);
    });

    it('deve marcar todos os requisitos como não cumpridos quando nenhum status for informado', async () => {
      await createComponent({ patient_request: { id: 77 } as PatientRequest });

      expect(component['requirements']()).toEqual([
        { label: LABELS.medical, fulfilled: false },
        { label: LABELS.social, fulfilled: false },
        { label: LABELS.travel, fulfilled: false },
        { label: LABELS.costAssistance, fulfilled: false },
      ]);
    });

    it.each([
      ['dados sem patient_request', {}],
      ['patient_request nulo', { patient_request: null }],
      ['MAT_DIALOG_DATA nulo', null],
    ])('deve retornar lista vazia quando %s', async (_label, dialogData) => {
      await createComponent(dialogData as PatientRequestRequirementDialogData | null);

      expect(component['patientRequest']()).toBeNull();
      expect(component['requirements']()).toEqual([]);
    });
  });

  describe.each(Object.keys(STATUS_FIELDS) as (keyof typeof STATUS_FIELDS)[])(
    'requisito %s',
    (key) => {
      const field = STATUS_FIELDS[key];
      const label = LABELS[key];

      it.each([
        ['true', true],
        ['1', 1],
        ['"1"', '1'],
      ])(`deve ser cumprido quando ${field} for %s`, async (_label, value) => {
        await createWithOverrides({ [field]: value });
        expect(fulfilledOf(label)).toBe(true);
      });

      it.each([
        ['false', false],
        ['0', 0],
        ['null', null],
        ['undefined', undefined],
        ['string vazia', ''],
      ])(`não deve ser cumprido quando ${field} for %s`, async (_label, value) => {
        await createWithOverrides({ [field]: value });
        expect(fulfilledOf(label)).toBe(false);
      });

      it(`deve avaliar ${field} de forma independente dos demais`, async () => {
        await createWithOverrides({ [field]: false });

        const others = (Object.keys(LABELS) as (keyof typeof LABELS)[]).filter((k) => k !== key);
        expect(fulfilledOf(label)).toBe(false);
        others.forEach((other) => expect(fulfilledOf(LABELS[other])).toBe(true));
      });
    }
  );
});