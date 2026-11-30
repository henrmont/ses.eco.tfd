import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/api-response.model';
import { PatientRequestOpinion } from '../models/patient-request-opinion.model';
import { PatientRequest } from '../models/patient-request.model';
import {
  OpinionPayload,
  PatientRequestOpinionService,
  UndoPatientRequestPayload,
} from './patient-request-opinion.service';

describe('PatientRequestOpinionService', () => {
  let service: PatientRequestOpinionService;
  let httpTesting: HttpTestingController;

  const baseUrl = `${environment.apiTfdUrl}/opinions`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        PatientRequestOpinionService,
      ],
    });

    service = TestBed.inject(PatientRequestOpinionService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('deve ser criado', () => {
    expect(service).toBeTruthy();
  });

  it('deve buscar solicitações por área (getPatientRequests)', () => {
    const mockRequests = [{ id: 1 }] as unknown as PatientRequest[];

    service.getPatientRequests('medical').subscribe((res) => {
      expect(res).toEqual(mockRequests);
    });

    const req = httpTesting.expectOne(`${baseUrl}/patient-requests/medical`);
    expect(req.request.method).toBe('GET');
    req.flush(mockRequests);
  });

  it('deve buscar solicitações arquivadas por área (getArchivePatientRequests)', () => {
    const mockRequests = [{ id: 2 }] as unknown as PatientRequest[];

    service.getArchivePatientRequests('social').subscribe((res) => {
      expect(res).toEqual(mockRequests);
    });

    const req = httpTesting.expectOne(`${baseUrl}/patient-requests/social/archived`);
    expect(req.request.method).toBe('GET');
    req.flush(mockRequests);
  });

  it('deve buscar histórico de solicitações (getHistoryPatientRequests)', () => {
    const mockHistory = [{ id: 3 }] as unknown as PatientRequest[];

    service.getHistoryPatientRequests(10, 25).subscribe((res) => {
      expect(res).toEqual(mockHistory);
    });

    const req = httpTesting.expectOne(`${baseUrl}/reports/10/patient-requests/25/history`);
    expect(req.request.method).toBe('GET');
    req.flush(mockHistory);
  });

  it('deve buscar pareceres da solicitação (getOpinions)', () => {
    const mockOpinions = [{ id: 5 }] as unknown as PatientRequestOpinion[];

    service.getOpinions('medical', 42).subscribe((res) => {
      expect(res).toEqual(mockOpinions);
    });

    const req = httpTesting.expectOne(`${baseUrl}/patient-requests/42/opinions`);
    expect(req.request.method).toBe('GET');
    req.flush(mockOpinions);
  });

  it('deve criar parecer (createOpinion)', () => {
    const payload: OpinionPayload = {
      name: 'Parecer Inicial',
      content: 'Conteúdo do parecer',
      is_approved: true,
    };
    const mockResponse: ApiResponse = { message: 'Criado com sucesso' };

    service.createOpinion('social', 15, payload).subscribe((res) => {
      expect(res).toEqual(mockResponse);
    });

    const req = httpTesting.expectOne(`${baseUrl}/patient-requests/15`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(payload);
    req.flush(mockResponse);
  });

  it('deve atualizar parecer (updateOpinion)', () => {
    const payload: OpinionPayload = {
      name: 'Parecer Atualizado',
      content: 'Novo conteúdo',
      is_approved: false,
    };
    const mockResponse: ApiResponse = { message: 'Atualizado com sucesso' };

    service.updateOpinion('medical', 77, payload).subscribe((res) => {
      expect(res).toEqual(mockResponse);
    });

    const req = httpTesting.expectOne(`${baseUrl}/77`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual(payload);
    req.flush(mockResponse);
  });

  it('deve excluir parecer (deleteOpinion)', () => {
    const mockResponse: ApiResponse = { message: 'Excluído com sucesso' };

    service.deleteOpinion('social', 88).subscribe((res) => {
      expect(res).toEqual(mockResponse);
    });

    const req = httpTesting.expectOne(`${baseUrl}/88`);
    expect(req.request.method).toBe('DELETE');
    req.flush(mockResponse);
  });

  it('deve desfazer solicitação com payload (undoPatientRequest)', () => {
    const payload: UndoPatientRequestPayload = {
      to: 'previous_step',
      reason: 'Ajuste necessário',
    };
    const mockResponse: ApiResponse = { message: 'Desfeito com sucesso' };

    service.undoPatientRequest('medical', 12, payload).subscribe((res) => {
      expect(res).toEqual(mockResponse);
    });

    const req = httpTesting.expectOne(`${baseUrl}/patient-requests/12/undo/medical`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual(payload);
    req.flush(mockResponse);
  });

  it('deve executar ações PATCH sem payload em solicitações', () => {
    const mockResponse: ApiResponse = { message: 'OK' };

    service.finishBackPatientRequest('medical', 1).subscribe((res) => {
      expect(res).toEqual(mockResponse);
    });
    const finishBackReq = httpTesting.expectOne(`${baseUrl}/patient-requests/1/finish-back/medical`);
    expect(finishBackReq.request.method).toBe('PATCH');
    expect(finishBackReq.request.body).toEqual({});
    finishBackReq.flush(mockResponse);

    service.archivePatientRequest('social', 2).subscribe((res) => {
      expect(res).toEqual(mockResponse);
    });
    const archiveReq = httpTesting.expectOne(`${baseUrl}/patient-requests/2/archive/social`);
    expect(archiveReq.request.method).toBe('PATCH');
    expect(archiveReq.request.body).toEqual({});
    archiveReq.flush(mockResponse);

    service.haltedPatientRequest('medical', 3).subscribe((res) => {
      expect(res).toEqual(mockResponse);
    });
    const haltedReq = httpTesting.expectOne(`${baseUrl}/patient-requests/3/halted/medical`);
    expect(haltedReq.request.method).toBe('PATCH');
    expect(haltedReq.request.body).toEqual({});
    haltedReq.flush(mockResponse);

    service.movePatientRequestFromArchive('social', 4).subscribe((res) => {
      expect(res).toEqual(mockResponse);
    });
    const moveArchiveReq = httpTesting.expectOne(
      `${baseUrl}/patient-requests/4/move-from-archive/social`
    );
    expect(moveArchiveReq.request.method).toBe('PATCH');
    expect(moveArchiveReq.request.body).toEqual({});
    moveArchiveReq.flush(mockResponse);

    service.movePatientRequestFromOthers('medical', 5).subscribe((res) => {
      expect(res).toEqual(mockResponse);
    });
    const moveOthersReq = httpTesting.expectOne(
      `${baseUrl}/patient-requests/5/move-from-others/medical`
    );
    expect(moveOthersReq.request.method).toBe('PATCH');
    expect(moveOthersReq.request.body).toEqual({});
    moveOthersReq.flush(mockResponse);
  });
});