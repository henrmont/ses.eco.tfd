// src/app/tfd/components/patients/patient-escort-detail/patient-escort-detail.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { saveAs } from 'file-saver';
import { Subject, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { StorageService } from '../../../../core/services/storage.service';
import { PatientEscort } from '../../../models/patient-escort.model';
import { PatientEscortDetailComponent } from './patient-escort-detail.component';

vi.mock('file-saver', () => ({
  saveAs: vi.fn(),
}));

type PatientEscortDetailDialogData = {
  patient_escort?: PatientEscort;
};

describe('PatientEscortDetailComponent', () => {
  let component: PatientEscortDetailComponent;
  let fixture: ComponentFixture<PatientEscortDetailComponent>;

  let storageServiceMock: {
    download: ReturnType<typeof vi.fn>;
  };

  const baseEscort: PatientEscort = {
    id: 12,
    name: 'Fernanda Rocha',
    document: '11144477705',
    cns: '700000000000001',
    cep: '78000000',
    birth_date: '1988-07-05',
  } as unknown as PatientEscort;

  async function createComponent(dialogData: PatientEscortDetailDialogData | null): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PatientEscortDetailComponent],
        providers: [
          { provide: 'AnimationModuleType', useValue: 'NoopAnimations' },
          { provide: StorageService, useValue: storageServiceMock },
          { provide: MAT_DIALOG_DATA, useValue: dialogData },
        ],
      })
      .overrideComponent(PatientEscortDetailComponent, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PatientEscortDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    storageServiceMock = {
      download: vi.fn(),
    };

    await createComponent({ patient_escort: { ...baseEscort } });
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('deve criar o componente, expor máscaras, escort e formattedBirthDate', () => {
    expect(component).toBeTruthy();
    expect(component['isDownloading']()).toBe(false);
    expect(component['masks']).toEqual({
      cpf: '000.000.000-00',
      cns: '000 0000 0000 0000',
      cep: '00000-000',
    });
    expect(component['escort']()?.name).toBe('Fernanda Rocha');
    expect(component['formattedBirthDate']()).toBe('05/07/1988');
  });

  it('deve retornar escort null e "Não informado" para data quando data ou patient_escort estiver ausente', async () => {
    await createComponent(null);

    expect(component['escort']()).toBeNull();
    expect(component['formattedBirthDate']()).toBe('Não informado');
  });

  describe('Computed formattedBirthDate', () => {
    it('deve formatar datas ISO com tempo ou espaço para DD/MM/YYYY', async () => {
      await createComponent({
        patient_escort: { birth_date: '1995-12-03T14:30:00Z' } as unknown as PatientEscort,
      });
      expect(component['formattedBirthDate']()).toBe('03/12/1995');

      await createComponent({
        patient_escort: { birth_date: '1995-12-03 00:00:00' } as unknown as PatientEscort,
      });
      expect(component['formattedBirthDate']()).toBe('03/12/1995');
    });

    it('deve retornar "Não informado" quando data não puder ser separada em ano-mês-dia', async () => {
      await createComponent({
        patient_escort: { birth_date: 'data-invalida' } as unknown as PatientEscort,
      });

      expect(component['formattedBirthDate']()).toBe('Não informado');
    });
  });

  describe('Download de arquivo (download)', () => {
    it('não deve chamar storageService.download quando archiveId for nulo ou undefined', () => {
      component['download'](null, 'arquivo.pdf');
      component['download'](undefined, 'arquivo.pdf');

      expect(storageServiceMock.download).not.toHaveBeenCalled();
      expect(saveAs).not.toHaveBeenCalled();
      expect(component['isDownloading']()).toBe(false);
    });

    it('deve ignorar nova chamada enquanto isDownloading for true e resetar ao finalizar', () => {
      const subject$ = new Subject<{ archive?: Blob }>();
      storageServiceMock.download.mockReturnValue(subject$.asObservable());

      component['download'](55, 'cns.pdf');
      expect(component['isDownloading']()).toBe(true);

      component['download'](55, 'cns.pdf');
      expect(storageServiceMock.download).toHaveBeenCalledTimes(1);

      const blob = new Blob(['conteudo'], { type: 'application/pdf' });
      subject$.next({ archive: blob });
      subject$.complete();

      expect(saveAs).toHaveBeenCalledWith(blob, 'cns.pdf');
      expect(component['isDownloading']()).toBe(false);
    });

    it('não deve chamar saveAs quando resposta não contiver archive', () => {
      storageServiceMock.download.mockReturnValue(of({}));

      component['download'](55, 'cns.pdf');

      expect(storageServiceMock.download).toHaveBeenCalledWith('tfd', 55);
      expect(saveAs).not.toHaveBeenCalled();
      expect(component['isDownloading']()).toBe(false);
    });
  });
});