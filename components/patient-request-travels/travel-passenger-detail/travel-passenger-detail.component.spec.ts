// src/app/tfd/components/patient-request-travels/travel-passenger-detail/travel-passenger-detail.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TravelGender } from '../../../enums/travel-gender';
import { TravelPassenger } from '../../../models/travel-passenger.model';
import { TravelPassengerDetailComponent } from './travel-passenger-detail.component';

type TravelPassengerDetailDialogData = {
  passenger?: TravelPassenger;
};

describe('TravelPassengerDetailComponent', () => {
  let component: TravelPassengerDetailComponent;
  let fixture: ComponentFixture<TravelPassengerDetailComponent>;

  async function createComponent(
    dialogData: TravelPassengerDetailDialogData | null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [TravelPassengerDetailComponent],
        providers: [{ provide: MAT_DIALOG_DATA, useValue: dialogData }],
      })
      .overrideComponent(TravelPassengerDetailComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(TravelPassengerDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente e resolver passenger, passengerName e passengerDocument a partir de patient', async () => {
    const passengerData = {
      id: 15,
      patient: { name: '  Maria Silva  ', document: '  12345678901  ' },
      escort: { name: 'Acompanhante', document: '99999999999' },
      name: 'Outro Nome',
    } as unknown as TravelPassenger;

    await createComponent({ passenger: passengerData });

    expect(component).toBeTruthy();
    expect(component['passenger']()).toEqual(passengerData);
    expect(component['passengerName']()).toBe('Maria Silva');
    expect(component['passengerDocument']()).toBe('12345678901');
  });

  it('deve usar escort como fallback para nome e documento, depois name e por fim fallback padrão', async () => {
    await createComponent({
      passenger: {
        id: 16,
        patient: { name: '   ', document: '   ' },
        escort: { name: '  José Acompanhante  ', document: '  98765432100  ' },
        name: 'Nome Alternativo',
      } as unknown as TravelPassenger,
    });
    expect(component['passengerName']()).toBe('José Acompanhante');
    expect(component['passengerDocument']()).toBe('98765432100');

    await createComponent({
      passenger: {
        id: 17,
        patient: null,
        escort: null,
        name: '  Nome Direto  ',
      } as unknown as TravelPassenger,
    });
    expect(component['passengerName']()).toBe('Nome Direto');
    expect(component['passengerDocument']()).toBeNull();

    await createComponent({
      passenger: { id: 18 } as unknown as TravelPassenger,
    });
    expect(component['passengerName']()).toBe('Não informado');
    expect(component['passengerDocument']()).toBeNull();

    await createComponent({});
    expect(component['passenger']()).toBeNull();
    expect(component['passengerName']()).toBe('Não informado');
    expect(component['passengerDocument']()).toBeNull();

    await createComponent(null);
    expect(component['passenger']()).toBeNull();
    expect(component['passengerName']()).toBe('Não informado');
    expect(component['passengerDocument']()).toBeNull();
  });

  describe('formatText(), getGenderLabel() e getPassengerTypeLabel()', () => {
    it('deve formatar textos e números ou retornar "Não informado" quando vazio/nulo/indefinido', async () => {
      await createComponent({});

      expect(component['formatText']('  OS-123  ')).toBe('OS-123');
      expect(component['formatText'](42)).toBe('42');
      expect(component['formatText'](0)).toBe('0');
      expect(component['formatText']('   ')).toBe('Não informado');
      expect(component['formatText'](null)).toBe('Não informado');
      expect(component['formatText'](undefined)).toBe('Não informado');
    });

    it('deve converter chave do TravelGender, retornar chave customizada ou fallback', async () => {
      await createComponent({});

      const [firstKey, firstLabel] = Object.entries(TravelGender)[0];
      expect(component['getGenderLabel'](`  ${firstKey}  `)).toBe(firstLabel);
      expect(component['getGenderLabel']('  OUTRO_SEXO  ')).toBe('OUTRO_SEXO');
      expect(component['getGenderLabel']('   ')).toBe('Não informado');
      expect(component['getGenderLabel'](null)).toBe('Não informado');
      expect(component['getGenderLabel'](undefined)).toBe('Não informado');
    });

    it('deve mapear tipos ADT e CHD, preservar outros tipos aparados e retornar fallback quando vazio', async () => {
      await createComponent({});

      expect(component['getPassengerTypeLabel']('adt')).toBe('Adulto (ADT)');
      expect(component['getPassengerTypeLabel']('  ADT  ')).toBe('Adulto (ADT)');
      expect(component['getPassengerTypeLabel']('chd')).toBe('Criança (CHD)');
      expect(component['getPassengerTypeLabel']('  CHD  ')).toBe('Criança (CHD)');
      expect(component['getPassengerTypeLabel']('  INF  ')).toBe('INF');
      expect(component['getPassengerTypeLabel']('   ')).toBe('Não informado');
      expect(component['getPassengerTypeLabel'](null)).toBe('Não informado');
      expect(component['getPassengerTypeLabel'](undefined)).toBe('Não informado');
    });
  });
});