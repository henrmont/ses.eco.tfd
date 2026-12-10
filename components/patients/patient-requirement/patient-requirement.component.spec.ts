// src/app/tfd/components/patients/patient-requirement/patient-requirement.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PatientCare } from '../../../models/patient-care.model';
import { PatientRequirementComponent } from './patient-requirement.component';

type PatientRequirementDialogData = {
  patient_care?: PatientCare;
};

describe('PatientRequirementComponent', () => {
  let component: PatientRequirementComponent;
  let fixture: ComponentFixture<PatientRequirementComponent>;

  async function createComponent(
    dialogData: PatientRequirementDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequirementComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequirementComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientRequirementComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await createComponent({
      patient_care: {
        has_reports: true,
        patient: {
          marital_status: 'CASADO',
          phone: '6533221100',
          cell_phone: '65999887766',
          email: 'paciente@exemplo.com',
          mother_name: 'Maria da Silva',
          city: 'Cuiabá',
          state: 'MT',
          file_cns_id: 1,
          file_document_id: 2,
          file_address_id: 3,
          patient_info: {
            control_number: 'CTRL-123',
            file_sigadoc_id: 4,
          },
        },
      } as unknown as PatientCare,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deve criar o componente e marcar todos os 12 requisitos como atendidos quando completos', () => {
    expect(component).toBeTruthy();

    const reqs = component['requirements']();
    expect(reqs).toHaveLength(12);
    expect(reqs.every((item) => item.fulfilled)).toBe(true);
  });

  it('deve retornar lista vazia quando patient_care ou MAT_DIALOG_DATA estiver ausente', async () => {
    await createComponent({});
    expect(component['requirements']()).toEqual([]);

    await createComponent(null);
    expect(component['requirements']()).toEqual([]);
  });

  it('deve avaliar corretamente strings vazias/em branco, números (incluindo 0 e NaN), booleanos e nulos', async () => {
    await createComponent({
      patient_care: {
        has_reports: false,
        patient: {
          marital_status: '   ',
          phone: '',
          cell_phone: '65999001122',
          email: null,
          mother_name: undefined,
          city: 0,
          state: Number.NaN,
          file_cns_id: null,
          file_document_id: undefined,
          file_address_id: 10,
          patient_info: {
            control_number: true,
            file_sigadoc_id: null,
          },
        },
      } as unknown as PatientCare,
    });

    const mapByLabel = Object.fromEntries(
      component['requirements']().map((r) => [r.label, r.fulfilled])
    );

    expect(mapByLabel['Estado civil']).toBe(false);
    expect(mapByLabel['Telefone ou celular de contato']).toBe(true);
    expect(mapByLabel['E-mail']).toBe(false);
    expect(mapByLabel['Nome da mãe']).toBe(false);
    expect(mapByLabel['Cidade']).toBe(true);
    expect(mapByLabel['Estado (UF)']).toBe(false);
    expect(mapByLabel['Número de controle']).toBe(true);
    expect(mapByLabel['Laudo cadastrado']).toBe(false);
    expect(mapByLabel['Comprovante do CNS']).toBe(false);
    expect(mapByLabel['Documento anexado (CPF/Certidão)']).toBe(false);
    expect(mapByLabel['Comprovante de endereço anexado']).toBe(true);
    expect(mapByLabel['SigaDoc anexado']).toBe(false);
  });

  it('deve avaliar apenas phone preenchido e cell_phone ausente como telefone válido', async () => {
    await createComponent({
      patient_care: {
        patient: {
          phone: '6533445566',
        },
      } as unknown as PatientCare,
    });

    const phoneReq = component['requirements']().find(
      (r) => r.label === 'Telefone ou celular de contato'
    );
    expect(phoneReq?.fulfilled).toBe(true);
  });
});