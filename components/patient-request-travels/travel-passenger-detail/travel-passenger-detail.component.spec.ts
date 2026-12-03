// src/app/tfd/components/patient-request-travels/travel-passenger-detail/travel-passenger-detail.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  TravelPassengerDetailComponent,
  TravelPassengerDetailDialogData,
} from './travel-passenger-detail.component';
import { TravelGender } from '../../../enums/travel-gender';
import { TravelPassenger } from '../../../models/travel-passenger.model';

describe('TravelPassengerDetailComponent', () => {
  let component: TravelPassengerDetailComponent;
  let fixture: ComponentFixture<TravelPassengerDetailComponent>;

  const baseDialogData: TravelPassengerDetailDialogData = {
    passenger: {
      id: 15,
      patient: {
        name: 'Maria Paciente',
        document: '12345678901',
      },
      escort: {
        name: 'Pedro Acompanhante',
        document: '98765432109',
      },
      name: 'Nome Direto',
    } as unknown as TravelPassenger,
  };

  async function createComponent(
    dialogData: TravelPassengerDetailDialogData | null = baseDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [TravelPassengerDetailComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(TravelPassengerDetailComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(TravelPassengerDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await createComponent();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deve criar o componente e expor passenger, passengerName e passengerDocument a partir de patient', () => {
    expect(component).toBeTruthy();
    expect(component['passenger']()).toEqual(baseDialogData.passenger);
    expect(component['passengerName']()).toBe('Maria Paciente');
    expect(component['passengerDocument']()).toBe('12345678901');
  });

  it('deve resolver passengerName e passengerDocument a partir de escort, name direto ou fallbacks', async () => {
    await createComponent({
      passenger: {
        id: 16,
        escort: {
          name: 'Pedro Acompanhante',
          document: '98765432109',
        },
        name: 'Nome Direto',
      } as unknown as TravelPassenger,
    });
    expect(component['passengerName']()).toBe('Pedro Acompanhante');
    expect(component['passengerDocument']()).toBe('98765432109');

    await createComponent({
      passenger: {
        id: 17,
        name: 'Nome Direto',
      } as unknown as TravelPassenger,
    });
    expect(component['passengerName']()).toBe('Nome Direto');
    expect(component['passengerDocument']()).toBeNull();

    await createComponent({
      passenger: { id: 18 } as unknown as TravelPassenger,
    });
    expect(component['passengerName']()).toBe('Não informado');
    expect(component['passengerDocument']()).toBeNull();

    await createComponent(null);
    expect(component['passenger']()).toBeNull();
    expect(component['passengerName']()).toBe('Não informado');
    expect(component['passengerDocument']()).toBeNull();
  });

  describe('getGenderLabel', () => {
    it('deve retornar "Não informado" quando key for nula, indefinida ou vazia', () => {
      expect(component['getGenderLabel'](null)).toBe('Não informado');
      expect(component['getGenderLabel'](undefined)).toBe('Não informado');
      expect(component['getGenderLabel']('')).toBe('Não informado');
    });

    it('deve retornar o label correspondente do enum TravelGender ou a própria key quando não encontrada', () => {
      const entries = Object.entries(TravelGender);
      if (entries.length > 0) {
        const [firstKey, firstValue] = entries[0];
        expect(component['getGenderLabel'](firstKey)).toBe(firstValue);
      }

      expect(component['getGenderLabel']('SEXO_DESCONHECIDO')).toBe('SEXO_DESCONHECIDO');
    });
  });

  describe('getPassengerTypeLabel', () => {
    it('deve retornar "Não informado" quando type for nulo, indefinido ou vazio', () => {
      expect(component['getPassengerTypeLabel'](null)).toBe('Não informado');
      expect(component['getPassengerTypeLabel'](undefined)).toBe('Não informado');
      expect(component['getPassengerTypeLabel']('')).toBe('Não informado');
    });

    it('deve mapear ADT e CHD (case-insensitive) e retornar o próprio valor para outros tipos', () => {
      expect(component['getPassengerTypeLabel']('ADT')).toBe('Adulto (ADT)');
      expect(component['getPassengerTypeLabel']('adt')).toBe('Adulto (ADT)');
      expect(component['getPassengerTypeLabel']('CHD')).toBe('Criança (CHD)');
      expect(component['getPassengerTypeLabel']('chd')).toBe('Criança (CHD)');
      expect(component['getPassengerTypeLabel']('INF')).toBe('INF');
    });
  });
});