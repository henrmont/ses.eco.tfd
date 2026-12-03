// src/app/tfd/components/patient-request-travels/patient-request-travel-requirement/patient-request-travel-requirement.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestTravelRequirementComponent,
  PatientRequestTravelRequirementDialogData,
} from './patient-request-travel-requirement.component';
import { PatientRequestTravel } from '../../../models/patient-request-travel.model';

describe('PatientRequestTravelRequirementComponent', () => {
  let component: PatientRequestTravelRequirementComponent;
  let fixture: ComponentFixture<PatientRequestTravelRequirementComponent>;

  const baseDialogData: PatientRequestTravelRequirementDialogData = {
    travel: {
      type: 'Ida e Volta',
      origin: 'Cuiabá',
      destination: 'São Paulo',
      departure_date: '2026-12-10',
      return_date: null,
      description: 'Viagem para consulta',
      passengers: [{ id: 1 }],
      routes: [{ id: 2 }],
    } as unknown as PatientRequestTravel,
  };

  async function createComponent(
    dialogData: PatientRequestTravelRequirementDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestTravelRequirementComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestTravelRequirementComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestTravelRequirementComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await createComponent();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deve criar o componente e avaliar todos os requisitos preenchidos', () => {
    expect(component).toBeTruthy();
    expect(component['requirements']()).toEqual([
      { label: 'Tipo de passagem', fulfilled: true },
      { label: 'Origem', fulfilled: true },
      { label: 'Destino', fulfilled: true },
      { label: 'Data de ida ou data de volta', fulfilled: true },
      { label: 'Descrição', fulfilled: true },
      { label: 'Tem passageiros cadastrados', fulfilled: true },
      { label: 'Tem rotas cadastradas', fulfilled: true },
    ]);
  });

  it('deve retornar lista vazia em requirements quando travel ou data estiverem ausentes', async () => {
    await createComponent({});
    expect(component['requirements']()).toEqual([]);

    await createComponent(null);
    expect(component['requirements']()).toEqual([]);
  });

  it('deve marcar requisitos como não atendidos para valores vazios, espaços em branco ou arrays vazios', async () => {
    await createComponent({
      travel: {
        type: '   ',
        origin: '',
        destination: null,
        departure_date: null,
        return_date: '   ',
        description: undefined,
        passengers: [],
        routes: null,
      } as unknown as PatientRequestTravel,
    });

    expect(component['requirements']()).toEqual([
      { label: 'Tipo de passagem', fulfilled: false },
      { label: 'Origem', fulfilled: false },
      { label: 'Destino', fulfilled: false },
      { label: 'Data de ida ou data de volta', fulfilled: false },
      { label: 'Descrição', fulfilled: false },
      { label: 'Tem passageiros cadastrados', fulfilled: false },
      { label: 'Tem rotas cadastradas', fulfilled: false },
    ]);
  });

  it('deve considerar apenas return_date válida quando departure_date estiver ausente e tratar números corretamente', async () => {
    await createComponent({
      travel: {
        type: 0,
        origin: Number.NaN,
        destination: 1,
        departure_date: null,
        return_date: '2026-12-20',
        description: 'Retorno',
        passengers: 'não é array',
        routes: [],
      } as unknown as PatientRequestTravel,
    });

    expect(component['requirements']()).toEqual([
      { label: 'Tipo de passagem', fulfilled: true },
      { label: 'Origem', fulfilled: false },
      { label: 'Destino', fulfilled: true },
      { label: 'Data de ida ou data de volta', fulfilled: true },
      { label: 'Descrição', fulfilled: true },
      { label: 'Tem passageiros cadastrados', fulfilled: false },
      { label: 'Tem rotas cadastradas', fulfilled: false },
    ]);
  });
});