// src/app/tfd/components/patient-request-travels/patient-request-travel-requirement/patient-request-travel-requirement.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PatientRequestTravel } from '../../../models/patient-request-travel.model';
import { PatientRequestTravelRequirementComponent } from './patient-request-travel-requirement.component';

type PatientRequestTravelRequirementDialogData = {
  travel?: PatientRequestTravel;
};

describe('PatientRequestTravelRequirementComponent', () => {
  let component: PatientRequestTravelRequirementComponent;
  let fixture: ComponentFixture<PatientRequestTravelRequirementComponent>;

  async function createComponent(
    dialogData: PatientRequestTravelRequirementDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestTravelRequirementComponent],
        providers: [{ provide: MAT_DIALOG_DATA, useValue: dialogData }],
      })
      .overrideComponent(PatientRequestTravelRequirementComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequestTravelRequirementComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente e marcar todos os 7 requisitos como atendidos quando completos', async () => {
    await createComponent({
      travel: {
        type: 'Ida e Volta',
        origin: 'Cuiabá',
        destination: 'São Paulo',
        departure_date: '2026-12-15',
        return_date: null,
        description: 'Consulta especializada',
        passengers: [{ id: 1 }],
        routes: [{ id: 10 }],
      } as unknown as PatientRequestTravel,
    });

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

  it('deve aceitar apenas return_date quando departure_date estiver ausente e avaliar valores numéricos e NaN corretamente', async () => {
    await createComponent({
      travel: {
        type: 1,
        origin: '   ',
        destination: Number.NaN,
        departure_date: undefined,
        return_date: '2026-12-18',
        description: '',
        passengers: [],
        routes: null,
      } as unknown as PatientRequestTravel,
    });

    expect(component['requirements']()).toEqual([
      { label: 'Tipo de passagem', fulfilled: true },
      { label: 'Origem', fulfilled: false },
      { label: 'Destino', fulfilled: false },
      { label: 'Data de ida ou data de volta', fulfilled: true },
      { label: 'Descrição', fulfilled: false },
      { label: 'Tem passageiros cadastrados', fulfilled: false },
      { label: 'Tem rotas cadastradas', fulfilled: false },
    ]);
  });

  it('deve retornar lista vazia quando travel ou MAT_DIALOG_DATA estiver ausente', async () => {
    await createComponent({});
    expect(component['requirements']()).toEqual([]);

    await createComponent(null);
    expect(component['requirements']()).toEqual([]);
  });
});