// src/app/tfd/components/patient-request-opinions/patient-request-opinion-detail/patient-request-opinion-detail.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { DomSanitizer } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PatientRequestOpinion } from '../../../models/patient-request-opinion.model';
import { PatientRequestOpinionDetailComponent } from './patient-request-opinion-detail.component';

type PatientRequestOpinionDetailDialogData = {
  opinion?: PatientRequestOpinion;
};

describe('PatientRequestOpinionDetailComponent', () => {
  let component: PatientRequestOpinionDetailComponent;
  let fixture: ComponentFixture<PatientRequestOpinionDetailComponent>;
  let sanitizer: DomSanitizer;
  let bypassSecurityTrustHtmlSpy: ReturnType<typeof vi.spyOn>;

  async function createComponent(
    dialogData: PatientRequestOpinionDetailDialogData | null = null
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestOpinionDetailComponent],
        providers: [
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestOpinionDetailComponent, {
        set: { template: '' },
      })
      .compileComponents();

    sanitizer = TestBed.inject(DomSanitizer);
    bypassSecurityTrustHtmlSpy = vi
      .spyOn(sanitizer, 'bypassSecurityTrustHtml')
      .mockImplementation((value: string) => `SAFE:${value}` as unknown as ReturnType<DomSanitizer['bypassSecurityTrustHtml']>);

    fixture = TestBed.createComponent(PatientRequestOpinionDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await createComponent();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deve criar o componente e inicializar computeds quando não há dados no dialog', () => {
    expect(component).toBeTruthy();
    expect(component['opinion']()).toBeUndefined();
    expect(component['professional']()).toBeUndefined();
    expect(component['sanitizedHtml']()).toBe('SAFE:');
    expect(bypassSecurityTrustHtmlSpy).toHaveBeenCalledWith('');
  });

  it('deve expor opinion, professional e sanitizedHtml quando opinion estiver presente', async () => {
    const mockOpinion = {
      id: 15,
      name: 'Parecer Cardiológico',
      content: '<p>Paciente apto para deslocamento.</p>',
      professional: {
        id: 7,
        name: 'Dra. Helena Costa',
      },
    } as unknown as PatientRequestOpinion;

    await createComponent({ opinion: mockOpinion });

    expect(component['opinion']()).toEqual(mockOpinion);
    expect(component['professional']()).toEqual(mockOpinion.professional);
    expect(component['sanitizedHtml']()).toBe(
      'SAFE:<p>Paciente apto para deslocamento.</p>'
    );
    expect(bypassSecurityTrustHtmlSpy).toHaveBeenCalledWith(
      '<p>Paciente apto para deslocamento.</p>'
    );
  });

  it('deve passar string vazia para bypassSecurityTrustHtml quando content estiver ausente ou vazio', async () => {
    await createComponent({
      opinion: { id: 16, content: '' } as unknown as PatientRequestOpinion,
    });
    expect(component['sanitizedHtml']()).toBe('SAFE:');
    expect(bypassSecurityTrustHtmlSpy).toHaveBeenCalledWith('');

    await createComponent({
      opinion: { id: 17 } as unknown as PatientRequestOpinion,
    });
    expect(component['sanitizedHtml']()).toBe('SAFE:');
    expect(bypassSecurityTrustHtmlSpy).toHaveBeenCalledWith('');
  });
});