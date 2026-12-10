// src/app/tfd/components/patients/patient-escort-requirement/patient-escort-requirement.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PatientEscort } from '../../../models/patient-escort.model';
import { PatientEscortRequirementComponent } from './patient-escort-requirement.component';

type PatientEscortRequirementDialogData = {
  patient_escort?: PatientEscort;
};

describe('PatientEscortRequirementComponent', () => {
  let component: PatientEscortRequirementComponent;
  let fixture: ComponentFixture<PatientEscortRequirementComponent>;

  const fullEscort: PatientEscort = {
    id: 1,
    name: 'Carlos Eduardo',
    relation: 'Cônjuge',
    city: 'Cuiabá',
    state: 'MT',
    file_cns_id: 10,
    file_document_id: 20,
    file_address_id: 30,
  } as unknown as PatientEscort;

  async function createComponent(
    dialogData: PatientEscortRequirementDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientEscortRequirementComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientEscortRequirementComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientEscortRequirementComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await createComponent({ patient_escort: { ...fullEscort } });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deve criar o componente e expor escort e os 7 requisitos preenchidos', () => {
    expect(component).toBeTruthy();
    expect(component['escort']()?.name).toBe('Carlos Eduardo');

    const reqs = component['requirements']();
    expect(reqs).toHaveLength(7);
    expect(reqs.every((item) => item.fulfilled)).toBe(true);
  });

  it('deve retornar escort null e requirements vazio quando data ou patient_escort estiver ausente', async () => {
    await createComponent(null);
    expect(component['escort']()).toBeNull();
    expect(component['requirements']()).toEqual([]);

    await createComponent({ patient_escort: undefined });
    expect(component['escort']()).toBeNull();
    expect(component['requirements']()).toEqual([]);
  });

  describe('Computed requirements e validação de valores', () => {
    it('deve marcar requisitos como não atendidos quando strings estiverem vazias ou com espaços e ids forem nulos/undefined', async () => {
      await createComponent({
        patient_escort: {
          name: '   ',
          relation: '',
          city: null,
          state: undefined,
          file_cns_id: null,
          file_document_id: undefined,
          file_address_id: null,
        } as unknown as PatientEscort,
      });

      const reqs = component['requirements']();
      expect(reqs).toEqual([
        { label: 'Nome Completo', fulfilled: false },
        { label: 'Grau de Parentesco / Relação', fulfilled: false },
        { label: 'Cidade', fulfilled: false },
        { label: 'Estado (UF)', fulfilled: false },
        { label: 'Comprovante do CNS', fulfilled: false },
        { label: 'Documento Anexado (CPF/RG)', fulfilled: false },
        { label: 'Comprovante de Endereço Anexado', fulfilled: false },
      ]);
    });

    it('deve tratar valores numéricos (incluindo NaN) e outros tipos não-string corretamente em hasValue', async () => {
      await createComponent({
        patient_escort: {
          name: 123 as unknown as string,
          relation: Number.NaN as unknown as string,
          city: true as unknown as string,
          state: 'SP',
          file_cns_id: 1,
          file_document_id: 2,
          file_address_id: 3,
        } as unknown as PatientEscort,
      });

      const reqs = component['requirements']();
      expect(reqs.find((r) => r.label === 'Nome Completo')?.fulfilled).toBe(true);
      expect(reqs.find((r) => r.label === 'Grau de Parentesco / Relação')?.fulfilled).toBe(false);
      expect(reqs.find((r) => r.label === 'Cidade')?.fulfilled).toBe(true);
      expect(reqs.find((r) => r.label === 'Estado (UF)')?.fulfilled).toBe(true);
    });
  });
});