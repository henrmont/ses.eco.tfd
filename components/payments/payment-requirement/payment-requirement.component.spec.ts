// src/app/tfd/components/payments/payment-requirement/payment-requirement.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Payment } from '../../../models/payment.model';
import { PaymentRequirementComponent } from './payment-requirement.component';

interface PaymentRequirementDialogData {
  payment?: Payment;
}

describe('PaymentRequirementComponent', () => {
  let component: PaymentRequirementComponent;
  let fixture: ComponentFixture<PaymentRequirementComponent>;

  const LABELS = {
    sigadoc: 'Número do Sigadoc',
    creditor: 'Registro do Credor (FIPLAN)',
    document_number: 'Número do documento',
  } as const;

  type RequirementField = keyof typeof LABELS;
  const FIELDS = Object.keys(LABELS) as RequirementField[];

  const completePayment = {
    id: 55,
    sigadoc: 'SIGA-2027/001',
    creditor: 'CRED-123',
    document_number: 'DOC-456',
  };

  const baseDialogData: PaymentRequirementDialogData = {
    payment: completePayment as unknown as Payment,
  };

  async function createComponent(dialogData: PaymentRequirementDialogData | null): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PaymentRequirementComponent],
        providers: [{ provide: MAT_DIALOG_DATA, useValue: dialogData }],
      })
      .overrideComponent(PaymentRequirementComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PaymentRequirementComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** Cria o componente com o pagamento completo sobrescrito pelos campos informados. */
  async function createWithOverrides(overrides: Record<string, unknown>): Promise<void> {
    await createComponent({
      payment: { ...completePayment, ...overrides } as unknown as Payment,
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

  it('deve criar o componente e expor os dados do pagamento', () => {
    expect(component).toBeTruthy();
    expect(component['data']).toEqual(baseDialogData);
    expect(component['payment']()).toEqual(completePayment);
  });

  describe('requirements()', () => {
    it('deve marcar todos os requisitos como cumpridos, na ordem esperada, quando o pagamento estiver completo', () => {
      expect(component['requirements']()).toEqual([
        { label: LABELS.sigadoc, fulfilled: true },
        { label: LABELS.creditor, fulfilled: true },
        { label: LABELS.document_number, fulfilled: true },
      ]);
    });

    it('deve marcar todos os requisitos como não cumpridos quando nenhum campo for informado', async () => {
      await createComponent({ payment: { id: 55 } as unknown as Payment });

      expect(component['requirements']()).toEqual([
        { label: LABELS.sigadoc, fulfilled: false },
        { label: LABELS.creditor, fulfilled: false },
        { label: LABELS.document_number, fulfilled: false },
      ]);
    });

    it.each([
      ['dados sem payment', {}],
      ['payment nulo', { payment: null }],
      ['MAT_DIALOG_DATA nulo', null],
    ])('deve retornar lista vazia quando %s', async (_label, dialogData) => {
      await createComponent(dialogData as PaymentRequirementDialogData | null);

      expect(component['payment']()).toBeNull();
      expect(component['requirements']()).toEqual([]);
    });
  });

  describe.each(FIELDS)('requisito %s (hasValue)', (field) => {
    const label = LABELS[field];

    it.each([
      ['null', null],
      ['undefined', undefined],
      ['string vazia', ''],
      ['string só com espaços', '   '],
      ['NaN', Number.NaN],
    ])(`não deve ser cumprido quando ${field} for %s`, async (_label, value) => {
      await createWithOverrides({ [field]: value });
      expect(fulfilledOf(label)).toBe(false);
    });

    it.each([
      ['string preenchida', 'ABC-123'],
      ['string com espaços nas bordas', '  ABC-123  '],
      ['número', 123],
      ['zero', 0],
      ['boolean false', false],
      ['boolean true', true],
      ['objeto', { id: 1 }],
      ['array vazio', []],
    ])(`deve ser cumprido quando ${field} for %s`, async (_label, value) => {
      await createWithOverrides({ [field]: value });
      expect(fulfilledOf(label)).toBe(true);
    });

    it(`deve avaliar ${field} de forma independente dos demais`, async () => {
      await createWithOverrides({ [field]: null });

      expect(fulfilledOf(label)).toBe(false);
      FIELDS.filter((other) => other !== field).forEach((other) => {
        expect(fulfilledOf(LABELS[other])).toBe(true);
      });
    });
  });
});