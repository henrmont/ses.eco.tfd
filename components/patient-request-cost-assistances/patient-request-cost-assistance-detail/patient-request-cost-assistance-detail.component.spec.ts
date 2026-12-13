// patient-request-cost-assistance-detail.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PatientRequestCostAssistance } from '../../../models/patient-request-cost-assistance.model';
import { PatientRequestCostAssistanceDetailComponent } from './patient-request-cost-assistance-detail.component';

interface PatientRequestCostAssistanceDetailDialogData {
  cost_assistance?: PatientRequestCostAssistance;
}

describe('PatientRequestCostAssistanceDetailComponent', () => {
  let component: PatientRequestCostAssistanceDetailComponent;
  let fixture: ComponentFixture<PatientRequestCostAssistanceDetailComponent>;

  const mockCostAssistance = {
    id: 55,
    name: 'Ajuda de custo Janeiro',
    type: 'Inicial',
    passenger: {
      id: 1,
      is_patient: true,
      patient: { id: 10, name: 'Maria da Silva' },
    },
  } as unknown as PatientRequestCostAssistance;

  const baseDialogData: PatientRequestCostAssistanceDetailDialogData = {
    cost_assistance: mockCostAssistance,
  };

  async function createComponent(
    dialogData: PatientRequestCostAssistanceDetailDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestCostAssistanceDetailComponent],
        providers: [{ provide: MAT_DIALOG_DATA, useValue: dialogData }],
      })
      .overrideComponent(PatientRequestCostAssistanceDetailComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestCostAssistanceDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** Cria o componente com uma ajuda de custo contendo o passageiro informado. */
  async function createWithPassenger(passenger: unknown): Promise<void> {
    await createComponent({
      cost_assistance: { id: 55, passenger } as unknown as PatientRequestCostAssistance,
    });
  }

  beforeEach(async () => {
    await createComponent(baseDialogData);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente e expor a ajuda de custo, o nome e o tipo do passageiro', () => {
    expect(component).toBeTruthy();
    expect(component['data']).toEqual(baseDialogData);
    expect(component['costAssistance']()).toEqual(mockCostAssistance);
    expect(component['passengerName']()).toBe('Maria da Silva');
    expect(component['passengerTypeLabel']()).toBe('Paciente');
  });

  describe('costAssistance()', () => {
    it.each([
      ['dados sem cost_assistance', {}],
      ['cost_assistance nula', { cost_assistance: null }],
      ['MAT_DIALOG_DATA nulo', null],
    ])(
      'deve retornar null e usar valores padrão de passageiro quando %s',
      async (_label, dialogData) => {
        await createComponent(dialogData as PatientRequestCostAssistanceDetailDialogData | null);

        expect(component['costAssistance']()).toBeNull();
        expect(component['passengerName']()).toBe('Não informado');
        expect(component['passengerTypeLabel']()).toBeNull();
      }
    );
  });

  describe('passengerName()', () => {
    it.each([
      ['passenger ausente', undefined],
      ['passenger nulo', null],
    ])('deve retornar "Não informado" quando %s', async (_label, passenger) => {
      await createWithPassenger(passenger);
      expect(component['passengerName']()).toBe('Não informado');
    });

    it('deve usar o próprio passageiro como entidade quando paciente não tiver o objeto patient', async () => {
      await createWithPassenger({ id: 1, is_patient: true, name: 'Paciente Direto' });
      expect(component['passengerName']()).toBe('Paciente Direto');
    });

    it('deve usar o nome do acompanhante quando não for paciente', async () => {
      await createWithPassenger({ id: 2, is_patient: false, escort: { id: 20, name: 'João Souza' } });
      expect(component['passengerName']()).toBe('João Souza');
    });

    it.each([
      ['paciente', { id: 1, is_patient: true, patient: { id: 10, full_name: 'Maria Completa' } }],
      ['acompanhante', { id: 2, is_patient: false, escort: { id: 20, full_name: 'João Completo' } }],
    ])('deve usar full_name quando name não existir (%s)', async (label, passenger) => {
      await createWithPassenger(passenger);
      expect(component['passengerName']()).toBe(
        label === 'paciente' ? 'Maria Completa' : 'João Completo'
      );
    });

    it.each([
      ['paciente sem name e full_name', { id: 1, is_patient: true, patient: { id: 10 } }],
      ['acompanhante sem name e full_name', { id: 2, is_patient: false, escort: { id: 20 } }],
      ['acompanhante sem objeto escort', { id: 2, is_patient: false }],
      ['acompanhante com escort nulo', { id: 2, is_patient: false, escort: null }],
      ['name e full_name nulos', { id: 2, is_patient: false, escort: { name: null, full_name: null } }],
    ])('deve retornar "Não informado" quando %s', async (_label, passenger) => {
      await createWithPassenger(passenger);
      expect(component['passengerName']()).toBe('Não informado');
    });

    it('deve manter string vazia em name, pois o fallback usa ?? (apenas null/undefined)', async () => {
      await createWithPassenger({
        id: 2,
        is_patient: false,
        escort: { name: '', full_name: 'Não usado' },
      });
      expect(component['passengerName']()).toBe('');
    });
  });

  describe('passengerTypeLabel()', () => {
    it.each([
      ['passenger ausente', undefined],
      ['passenger nulo', null],
    ])('deve retornar null quando %s', async (_label, passenger) => {
      await createWithPassenger(passenger);
      expect(component['passengerTypeLabel']()).toBeNull();
    });

    it.each([
      ['true', true],
      ['1', 1],
    ])('deve retornar "Paciente" quando is_patient for %s', async (_label, value) => {
      await createWithPassenger({ id: 1, is_patient: value });
      expect(component['passengerTypeLabel']()).toBe('Paciente');
    });

    it.each([
      ['false', false],
      ['0', 0],
      ['null', null],
      ['ausente', undefined],
    ])('deve retornar "Acompanhante" quando is_patient for %s', async (_label, value) => {
      await createWithPassenger({ id: 2, is_patient: value, escort: { name: 'João' } });
      expect(component['passengerTypeLabel']()).toBe('Acompanhante');
    });
  });
});