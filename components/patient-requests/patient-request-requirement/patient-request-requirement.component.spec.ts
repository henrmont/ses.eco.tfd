// src/app/tfd/components/patient-requests/patient-request-requirement/patient-request-requirement.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PatientRequest } from '../../../models/patient-request.model';
import { PatientRequestRequirementComponent } from './patient-request-requirement.component';

describe('PatientRequestRequirementComponent', () => {
  let component: PatientRequestRequirementComponent;
  let fixture: ComponentFixture<PatientRequestRequirementComponent>;

  async function createComponent(dialogData: unknown = null): Promise<void> {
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

  beforeEach(async () => {
    await createComponent();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deve criar o componente e retornar lista vazia quando não houver patient_request', () => {
    expect(component).toBeTruthy();
    expect(component['requirements']()).toEqual([]);
  });

  it('deve retornar apenas Avaliação Médica e Avaliação Social quando o tipo for entrada (case-insensitive)', async () => {
    await createComponent({
      patient_request: {
        type: 'ENTRADA',
        medical_status: true,
        social_status: false,
        travel_status: true,
        cost_assistance_status: true,
      } as unknown as PatientRequest,
    });

    expect(component['requirements']()).toEqual([
      { label: 'Avaliação Médica', fulfilled: true },
      { label: 'Avaliação Social', fulfilled: false },
    ]);
  });

  it('deve incluir TFD / Viagem e Ajuda de Custo quando o tipo não for entrada', async () => {
    await createComponent({
      patient_request: {
        type: 'Agendamento',
        medical_status: true,
        social_status: true,
        travel_status: false,
        cost_assistance_status: true,
      } as unknown as PatientRequest,
    });

    expect(component['requirements']()).toEqual([
      { label: 'Avaliação Médica', fulfilled: true },
      { label: 'Avaliação Social', fulfilled: true },
      { label: 'TFD / Viagem', fulfilled: false },
      { label: 'Ajuda de Custo', fulfilled: true },
    ]);
  });

  it('deve tratar status falsy/ausentes e solicitação sem tipo como não entrada', async () => {
    await createComponent({
      patient_request: {} as unknown as PatientRequest,
    });

    expect(component['requirements']()).toEqual([
      { label: 'Avaliação Médica', fulfilled: false },
      { label: 'Avaliação Social', fulfilled: false },
      { label: 'TFD / Viagem', fulfilled: false },
      { label: 'Ajuda de Custo', fulfilled: false },
    ]);
  });
});