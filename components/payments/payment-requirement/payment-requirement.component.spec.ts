// src/app/tfd/components/payments/payment-requirement/payment-requirement.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  PaymentRequirementComponent,
  PaymentRequirementDialogData,
} from './payment-requirement.component';
import { Payment } from '../../../models/payment.model';

describe('PaymentRequirementComponent', () => {
  let component: PaymentRequirementComponent;
  let fixture: ComponentFixture<PaymentRequirementComponent>;

  async function createComponent(
    dialogData: PaymentRequirementDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PaymentRequirementComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PaymentRequirementComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PaymentRequirementComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await createComponent({
      payment: {
        id: 33,
        sigadoc: 'SIG-12345',
        creditor: { id: 10 },
        document_number: 202601,
      } as unknown as Payment,
    });
  });

  it('deve criar o componente e avaliar todos os requisitos como atendidos', () => {
    expect(component).toBeTruthy();
    expect(component['requirements']()).toEqual([
      { label: 'Número do Sigadoc', fulfilled: true },
      { label: 'Registro do Credor (FIPLAN)', fulfilled: true },
      { label: 'Número do documento', fulfilled: true },
    ]);
  });

  it('deve retornar lista vazia quando data ou payment estiverem ausentes', async () => {
    await createComponent(null);
    expect(component['requirements']()).toEqual([]);

    await createComponent({});
    expect(component['requirements']()).toEqual([]);
  });

  it('deve avaliar valores nulos, indefinidos, strings vazias/em branco, NaN, zero e objetos como esperado', async () => {
    await createComponent({
      payment: {
        sigadoc: '   ',
        creditor: null,
        document_number: undefined,
      } as unknown as Payment,
    });

    expect(component['requirements']()).toEqual([
      { label: 'Número do Sigadoc', fulfilled: false },
      { label: 'Registro do Credor (FIPLAN)', fulfilled: false },
      { label: 'Número do documento', fulfilled: false },
    ]);

    await createComponent({
      payment: {
        sigadoc: '001/2026',
        creditor: 'CRED-01',
        document_number: 0,
      } as unknown as Payment,
    });

    expect(component['requirements']()).toEqual([
      { label: 'Número do Sigadoc', fulfilled: true },
      { label: 'Registro do Credor (FIPLAN)', fulfilled: true },
      { label: 'Número do documento', fulfilled: true },
    ]);

    await createComponent({
      payment: {
        sigadoc: { code: 'A1' },
        creditor: '',
        document_number: Number.NaN,
      } as unknown as Payment,
    });

    expect(component['requirements']()).toEqual([
      { label: 'Número do Sigadoc', fulfilled: true },
      { label: 'Registro do Credor (FIPLAN)', fulfilled: false },
      { label: 'Número do documento', fulfilled: false },
    ]);
  });
});