import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PatientRequestOpinionDetailComponent,
  PatientRequestOpinionDetailDialogData,
} from './patient-request-opinion-detail.component';
import { PatientRequestOpinion } from '../../../models/patient-request-opinion.model';

describe('PatientRequestOpinionDetailComponent', () => {
  let component: PatientRequestOpinionDetailComponent;
  let fixture: ComponentFixture<PatientRequestOpinionDetailComponent>;
  let bypassSecurityTrustHtmlSpy: ReturnType<typeof vi.spyOn>;

  const defaultDialogData: PatientRequestOpinionDetailDialogData = {
    opinion: {
      id: 21,
      name: 'Parecer Clínico',
      content: '<p>Encaminhamento <strong>aprovado</strong>.</p>',
      is_approved: true,
      professional: {
        id: 8,
        name: 'Dr. Ricardo Lima',
      },
    } as unknown as PatientRequestOpinion,
  };

  async function createComponent(
    dialogData: PatientRequestOpinionDetailDialogData | null = defaultDialogData
  ): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientRequestOpinionDetailComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientRequestOpinionDetailComponent, {
        set: { template: '' },
      })
      .compileComponents();

    const sanitizer = TestBed.inject(DomSanitizer);
    bypassSecurityTrustHtmlSpy = vi
      .spyOn(sanitizer, 'bypassSecurityTrustHtml')
      .mockImplementation((value: string) => `SAFE(${value})` as unknown as SafeHtml);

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

  it('deve criar o componente e expor opinion, professional e sanitizedHtml', () => {
    expect(component).toBeTruthy();
    expect(component['opinion']()).toEqual(defaultDialogData.opinion);
    expect(component['professional']()).toEqual({
      id: 8,
      name: 'Dr. Ricardo Lima',
    });
    expect(component['sanitizedHtml']()).toBe(
      'SAFE(<p>Encaminhamento <strong>aprovado</strong>.</p>)'
    );
    expect(bypassSecurityTrustHtmlSpy).toHaveBeenCalledWith(
      '<p>Encaminhamento <strong>aprovado</strong>.</p>'
    );
  });

  it('deve usar string vazia como fallback em sanitizedHtml quando content estiver ausente ou data for nulo', async () => {
    await createComponent({
      opinion: { id: 22 } as unknown as PatientRequestOpinion,
    });

    expect(component['opinion']()).toEqual({ id: 22 });
    expect(component['professional']()).toBeUndefined();
    expect(component['sanitizedHtml']()).toBe('SAFE()');
    expect(bypassSecurityTrustHtmlSpy).toHaveBeenLastCalledWith('');

    await createComponent(null);

    expect(component['opinion']()).toBeUndefined();
    expect(component['professional']()).toBeUndefined();
    expect(component['sanitizedHtml']()).toBe('SAFE()');
    expect(bypassSecurityTrustHtmlSpy).toHaveBeenLastCalledWith('');
  });
});