// src/app/tfd/components/patient-request-accountabilities/patient-request-accountability-detail/patient-request-accountability-detail.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PatientRequestAccountability } from '../../../models/patient-request-accountability.model';
import { PatientRequestAccountabilityDetailComponent } from './patient-request-accountability-detail.component';

interface PatientRequestAccountabilityDetailDialogData {
  accountability?: PatientRequestAccountability;
}

describe('PatientRequestAccountabilityDetailComponent', () => {
  let component: PatientRequestAccountabilityDetailComponent;
  let fixture: ComponentFixture<PatientRequestAccountabilityDetailComponent>;

  const mockDailies = [
    { id: 1, amount: 2, daily_cost: { id: 1, name: 'Diária Completa', value: 150 } },
    { id: 2, amount: 1, daily_cost: { id: 2, name: 'Meia Diária', value: 75 } },
  ];

  const mockAccountability = {
    id: 88,
    name: 'Prestação Janeiro',
    total_dailies: 375,
    created_at: '2026-01-15T10:00:00Z',
    accountability_dailies: mockDailies,
  } as unknown as PatientRequestAccountability;

  const baseDialogData: PatientRequestAccountabilityDetailDialogData = {
    accountability: mockAccountability,
  };

  async function createComponent(
    dialogData: PatientRequestAccountabilityDetailDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestAccountabilityDetailComponent],
        providers: [{ provide: MAT_DIALOG_DATA, useValue: dialogData }],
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
    await createComponent(baseDialogData);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente e expor a prestação de contas e suas diárias', () => {
    expect(component).toBeTruthy();
    expect(component['data']).toEqual(baseDialogData);
    expect(component['accountability']()).toEqual(mockAccountability);
    expect(component['accountabilityDailies']()).toEqual(mockDailies);
  });

  it('deve expor as configurações de exibição (fallback, moeda e data)', () => {
    expect(component['fallbackValue']).toBe('Não informado');
    expect(component['currencyCode']).toBe('BRL');
    expect(component['currencyDisplay']).toBe('symbol');
    expect(component['currencyDigitsInfo']).toBe('1.2-2');
    expect(component['dateFormat']).toBe('dd/MM/yyyy');
  });

  describe('accountability()', () => {
    it.each([
      ['dados sem accountability', {}],
      ['accountability nula', { accountability: null }],
      ['MAT_DIALOG_DATA nulo', null],
    ])('deve retornar null quando %s', async (_label, dialogData) => {
      await createComponent(dialogData as PatientRequestAccountabilityDetailDialogData | null);

      expect(component['accountability']()).toBeNull();
      expect(component['accountabilityDailies']()).toEqual([]);
    });
  });

  describe('accountabilityDailies()', () => {
    it.each([
      ['accountability_dailies ausente', { id: 1 }],
      ['accountability_dailies nulo', { id: 1, accountability_dailies: null }],
    ])('deve retornar lista vazia quando %s', async (_label, accountability) => {
      await createComponent({
        accountability: accountability as unknown as PatientRequestAccountability,
      });

      expect(component['accountability']()).toEqual(accountability);
      expect(component['accountabilityDailies']()).toEqual([]);
    });

    it('deve manter lista vazia quando accountability_dailies vier vazio', async () => {
      await createComponent({
        accountability: {
          id: 2,
          accountability_dailies: [],
        } as unknown as PatientRequestAccountability,
      });

      expect(component['accountabilityDailies']()).toEqual([]);
    });
  });
});