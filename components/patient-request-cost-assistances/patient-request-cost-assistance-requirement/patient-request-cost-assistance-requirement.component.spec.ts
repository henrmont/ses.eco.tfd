// patient-request-cost-assistance-requirement.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PatientRequestCostAssistance } from '../../../models/patient-request-cost-assistance.model';
import { PatientRequestCostAssistanceRequirementComponent } from './patient-request-cost-assistance-requirement.component';

interface PatientRequestCostAssistanceRequirementDialogData {
  cost_assistance?: PatientRequestCostAssistance;
}

describe('PatientRequestCostAssistanceRequirementComponent', () => {
  let component: PatientRequestCostAssistanceRequirementComponent;
  let fixture: ComponentFixture<PatientRequestCostAssistanceRequirementComponent>;

  const LABELS = {
    creditor: 'Credor (Paciente ou Acompanhante)',
    bank: 'Banco',
    agency: 'Agência',
    account: 'Conta',
    dailies: 'Diárias cadastradas',
  } as const;

  const completeCostAssistance = {
    id: 55,
    passenger: { id: 1, is_patient: true },
    bank: '001',
    agency: '1234',
    account: '56789-0',
    cost_assistance_dailies: [{ id: 1 }],
  };

  const baseDialogData: PatientRequestCostAssistanceRequirementDialogData = {
    cost_assistance: completeCostAssistance as unknown as PatientRequestCostAssistance,
  };

  async function createComponent(
    dialogData: PatientRequestCostAssistanceRequirementDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestCostAssistanceRequirementComponent],
        providers: [{ provide: MAT_DIALOG_DATA, useValue: dialogData }],
      })
      .overrideComponent(PatientRequestCostAssistanceRequirementComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestCostAssistanceRequirementComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** Cria o componente com a ajuda de custo completa sobrescrita pelos campos informados. */
  async function createWithOverrides(overrides: Record<string, unknown>): Promise<void> {
    await createComponent({
      cost_assistance: {
        ...completeCostAssistance,
        ...overrides,
      } as unknown as PatientRequestCostAssistance,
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

  it('deve criar o componente e expor os dados da ajuda de custo', () => {
    expect(component).toBeTruthy();
    expect(component['data']).toEqual(baseDialogData);
    expect(component['costAssistance']()).toEqual(completeCostAssistance);
  });

  describe('requirements()', () => {
    it('deve marcar todos os requisitos como cumpridos, na ordem esperada, quando a ajuda de custo estiver completa', () => {
      expect(component['requirements']()).toEqual([
        { label: LABELS.creditor, fulfilled: true },
        { label: LABELS.bank, fulfilled: true },
        { label: LABELS.agency, fulfilled: true },
        { label: LABELS.account, fulfilled: true },
        { label: LABELS.dailies, fulfilled: true },
      ]);
    });

    it('deve marcar todos os requisitos como não cumpridos quando a ajuda de custo estiver vazia', async () => {
      await createComponent({ cost_assistance: { id: 55 } as PatientRequestCostAssistance });

      expect(component['requirements']()).toEqual([
        { label: LABELS.creditor, fulfilled: false },
        { label: LABELS.bank, fulfilled: false },
        { label: LABELS.agency, fulfilled: false },
        { label: LABELS.account, fulfilled: false },
        { label: LABELS.dailies, fulfilled: false },
      ]);
    });

    it.each([
      ['dados sem cost_assistance', {}],
      ['cost_assistance nula', { cost_assistance: null }],
      ['MAT_DIALOG_DATA nulo', null],
    ])('deve retornar lista vazia quando %s', async (_label, dialogData) => {
      await createComponent(
        dialogData as PatientRequestCostAssistanceRequirementDialogData | null
      );

      expect(component['costAssistance']()).toBeNull();
      expect(component['requirements']()).toEqual([]);
    });
  });

  describe('hasValue() aplicado aos campos', () => {
    it.each([
      ['null', null],
      ['undefined', undefined],
      ['string vazia', ''],
      ['string só com espaços', '   '],
      ['NaN', Number.NaN],
    ])('deve considerar o banco não informado quando o valor for %s', async (_label, value) => {
      await createWithOverrides({ bank: value });
      expect(fulfilledOf(LABELS.bank)).toBe(false);
    });

    it.each([
      ['string preenchida', '001'],
      ['string com espaços nas bordas', '  001  '],
      ['número', 1],
      ['zero', 0],
      ['boolean false', false],
      ['objeto', { code: '001' }],
    ])('deve considerar o banco informado quando o valor for %s', async (_label, value) => {
      await createWithOverrides({ bank: value });
      expect(fulfilledOf(LABELS.bank)).toBe(true);
    });

    it('deve avaliar agência e conta de forma independente', async () => {
      await createWithOverrides({ agency: '   ', account: 123 });

      expect(fulfilledOf(LABELS.agency)).toBe(false);
      expect(fulfilledOf(LABELS.account)).toBe(true);
      expect(fulfilledOf(LABELS.bank)).toBe(true);
    });

    it.each([
      ['passenger nulo', null, false],
      ['passenger ausente', undefined, false],
      ['passenger objeto', { id: 2, is_patient: false }, true],
      ['passenger objeto vazio', {}, true],
    ])(
      'deve avaliar o credor quando %s',
      async (_label, passenger, expected) => {
        await createWithOverrides({ passenger });
        expect(fulfilledOf(LABELS.creditor)).toBe(expected);
      }
    );
  });

  describe('requisito de diárias', () => {
    it.each([
      ['cost_assistance_dailies vazio', []],
      ['cost_assistance_dailies nulo', null],
      ['cost_assistance_dailies ausente', undefined],
      ['cost_assistance_dailies não é array', { id: 1 }],
    ])('deve marcar diárias como não cumpridas quando %s', async (_label, dailies) => {
      await createWithOverrides({ cost_assistance_dailies: dailies });
      expect(fulfilledOf(LABELS.dailies)).toBe(false);
    });

    it('deve marcar diárias como cumpridas quando houver ao menos uma diária', async () => {
      await createWithOverrides({ cost_assistance_dailies: [{ id: 1 }, { id: 2 }] });
      expect(fulfilledOf(LABELS.dailies)).toBe(true);
    });
  });
});