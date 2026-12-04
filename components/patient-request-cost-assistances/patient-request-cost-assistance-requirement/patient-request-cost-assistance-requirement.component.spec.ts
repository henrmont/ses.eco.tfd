// src/app/tfd/components/patient-request-cost-assistances/patient-request-cost-assistance-requirement/patient-request-cost-assistance-requirement.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestCostAssistanceRequirementComponent,
  PatientRequestCostAssistanceRequirementDialogData,
} from './patient-request-cost-assistance-requirement.component';
import { PatientRequestCostAssistance } from '../../../models/patient-request-cost-assistance.model';

describe('PatientRequestCostAssistanceRequirementComponent', () => {
  let component: PatientRequestCostAssistanceRequirementComponent;
  let fixture: ComponentFixture<PatientRequestCostAssistanceRequirementComponent>;

  const completeCostAssistance: PatientRequestCostAssistance = {
    id: 77,
    passenger: { id: 1, name: 'João Paciente' },
    bank: 'Banco do Brasil',
    agency: '1234-5',
    account: '98765-4',
    cost_assistance_dailies: [{ id: 10, amount: 2 }],
  } as unknown as PatientRequestCostAssistance;

  const baseDialogData: PatientRequestCostAssistanceRequirementDialogData = {
    cost_assistance: completeCostAssistance,
  };

  async function createComponent(
    dialogData: PatientRequestCostAssistanceRequirementDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestCostAssistanceRequirementComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestCostAssistanceRequirementComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestCostAssistanceRequirementComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await createComponent();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deve criar o componente e marcar todos os requisitos como atendidos quando completos', () => {
    expect(component).toBeTruthy();
    expect(component['requirements']()).toEqual([
      { label: 'Credor (Paciente ou Acompanhante)', fulfilled: true },
      { label: 'Banco', fulfilled: true },
      { label: 'Agência', fulfilled: true },
      { label: 'Conta', fulfilled: true },
      { label: 'Diárias cadastradas', fulfilled: true },
    ]);
  });

  it('deve retornar lista vazia quando cost_assistance ou dialogData estiverem ausentes', async () => {
    await createComponent(null);
    expect(component['requirements']()).toEqual([]);

    await createComponent({});
    expect(component['requirements']()).toEqual([]);
  });

  it('deve avaliar corretamente strings vazias/espaços, números (incluindo NaN) e lista de diárias vazia', async () => {
    await createComponent({
      cost_assistance: {
        id: 78,
        passenger: 0,
        bank: '   ',
        agency: '',
        account: Number.NaN,
        cost_assistance_dailies: [],
      } as unknown as PatientRequestCostAssistance,
    });

    expect(component['requirements']()).toEqual([
      { label: 'Credor (Paciente ou Acompanhante)', fulfilled: true },
      { label: 'Banco', fulfilled: false },
      { label: 'Agência', fulfilled: false },
      { label: 'Conta', fulfilled: false },
      { label: 'Diárias cadastradas', fulfilled: false },
    ]);
  });

  it('deve marcar campos nulos ou indefinidos como não atendidos', async () => {
    await createComponent({
      cost_assistance: {
        id: 79,
        passenger: null,
        bank: undefined,
        agency: null,
        account: undefined,
        cost_assistance_dailies: undefined,
      } as unknown as PatientRequestCostAssistance,
    });

    expect(component['requirements']()).toEqual([
      { label: 'Credor (Paciente ou Acompanhante)', fulfilled: false },
      { label: 'Banco', fulfilled: false },
      { label: 'Agência', fulfilled: false },
      { label: 'Conta', fulfilled: false },
      { label: 'Diárias cadastradas', fulfilled: false },
    ]);
  });
});