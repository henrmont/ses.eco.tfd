// src/app/tfd/components/patient-request-cost-assistances/patient-request-cost-assistance-detail/patient-request-cost-assistance-detail.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestCostAssistanceDetailComponent,
  PatientRequestCostAssistanceDetailDialogData,
} from './patient-request-cost-assistance-detail.component';
import { PatientRequestCostAssistance } from '../../../models/patient-request-cost-assistance.model';

describe('PatientRequestCostAssistanceDetailComponent', () => {
  let component: PatientRequestCostAssistanceDetailComponent;
  let fixture: ComponentFixture<PatientRequestCostAssistanceDetailComponent>;

  const baseDialogData: PatientRequestCostAssistanceDetailDialogData = {
    cost_assistance: {
      id: 77,
      name: 'Ajuda de Custo Inicial',
      passenger: {
        is_patient: true,
        patient: { name: 'João Paciente' },
      },
    } as unknown as PatientRequestCostAssistance,
  };

  async function createComponent(
    dialogData: PatientRequestCostAssistanceDetailDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestCostAssistanceDetailComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestCostAssistanceDetailComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestCostAssistanceDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await createComponent();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deve criar o componente e expor dados do passageiro quando for paciente', () => {
    expect(component).toBeTruthy();
    expect(component['data']).toEqual(baseDialogData);
    expect(component['passengerName']).toBe('João Paciente');
    expect(component['passengerTypeLabel']).toBe('Paciente');
  });

  it('deve usar o próprio passengerRelation como entidade de fallback quando is_patient for true e patient estiver ausente', async () => {
    await createComponent({
      cost_assistance: {
        id: 78,
        passenger: {
          is_patient: true,
          full_name: 'Carlos da Silva',
        },
      } as unknown as PatientRequestCostAssistance,
    });

    expect(component['passengerName']).toBe('Carlos da Silva');
    expect(component['passengerTypeLabel']).toBe('Paciente');
  });

  it('deve expor dados do acompanhante usando name ou full_name quando is_patient for false', async () => {
    await createComponent({
      cost_assistance: {
        id: 79,
        passenger: {
          is_patient: false,
          escort: { name: 'Ana Acompanhante' },
        },
      } as unknown as PatientRequestCostAssistance,
    });

    expect(component['passengerName']).toBe('Ana Acompanhante');
    expect(component['passengerTypeLabel']).toBe('Acompanhante');

    await createComponent({
      cost_assistance: {
        id: 80,
        passenger: {
          is_patient: false,
          escort: { full_name: 'Bruno Acompanhante' },
        },
      } as unknown as PatientRequestCostAssistance,
    });

    expect(component['passengerName']).toBe('Bruno Acompanhante');
    expect(component['passengerTypeLabel']).toBe('Acompanhante');
  });

  it('deve retornar "Não informado" e null quando passenger ou cost_assistance estiverem ausentes', async () => {
    await createComponent({
      cost_assistance: {
        id: 81,
        passenger: {
          is_patient: false,
          escort: {},
        },
      } as unknown as PatientRequestCostAssistance,
    });

    expect(component['passengerName']).toBe('Não informado');
    expect(component['passengerTypeLabel']).toBe('Acompanhante');

    await createComponent({
      cost_assistance: { id: 82 } as unknown as PatientRequestCostAssistance,
    });

    expect(component['passengerName']).toBe('Não informado');
    expect(component['passengerTypeLabel']).toBeNull();

    await createComponent(null);

    expect(component['passengerName']).toBe('Não informado');
    expect(component['passengerTypeLabel']).toBeNull();
  });
});