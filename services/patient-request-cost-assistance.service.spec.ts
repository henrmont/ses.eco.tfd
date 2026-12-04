// src/app/tfd/services/patient-request-cost-assistance.service.spec.ts
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/api-response.model';
import { CostAssistanceDaily } from '../models/cost-assistance-daily.model';
import { DailyCost } from '../models/daily-cost.model';
import { PatientRequestCostAssistance } from '../models/patient-request-cost-assistance.model';
import { PatientRequest } from '../models/patient-request.model';
import { Professional } from '../models/professional.model';
import {
  PatientRequestCostAssistanceService,
  ProcessCostAssistanceToPaymentPayload,
} from './patient-request-cost-assistance.service';

describe('PatientRequestCostAssistanceService', () => {
  let service: PatientRequestCostAssistanceService;
  let httpTesting: HttpTestingController;

  const baseUrl = `${environment.apiTfdUrl}/cost-assistances`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        PatientRequestCostAssistanceService,
      ],
    });

    service = TestBed.inject(PatientRequestCostAssistanceService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('deve ser criado', () => {
    expect(service).toBeTruthy();
  });

  it('deve executar requisições GET de consulta', () => {
    const mockRequests = [{ id: 1 }] as unknown as PatientRequest[];
    service.getPatientRequests().subscribe((res) => expect(res).toEqual(mockRequests));
    const req1 = httpTesting.expectOne(`${baseUrl}/patient-requests`);
    expect(req1.request.method).toBe('GET');
    req1.flush(mockRequests);

    const mockArchived = [{ id: 2 }] as unknown as PatientRequest[];
    service.getArchivePatientRequests().subscribe((res) => expect(res).toEqual(mockArchived));
    const req2 = httpTesting.expectOne(`${baseUrl}/patient-requests/archived`);
    expect(req2.request.method).toBe('GET');
    req2.flush(mockArchived);

    const mockHistory = [{ id: 3 }] as unknown as PatientRequest[];
    service.getHistoryPatientRequests(8, 19).subscribe((res) => expect(res).toEqual(mockHistory));
    const req3 = httpTesting.expectOne(`${baseUrl}/patient-requests/8/19/history`);
    expect(req3.request.method).toBe('GET');
    req3.flush(mockHistory);

    const mockBalance = 980.0;
    service.getBalance(10).subscribe((res) => expect(res).toBe(mockBalance));
    const req4 = httpTesting.expectOne(`${baseUrl}/patient-cares/10/balance`);
    expect(req4.request.method).toBe('GET');
    req4.flush(mockBalance);

    const mockCostAssistances = [{ id: 4 }] as unknown as PatientRequestCostAssistance[];
    service.getCostAssistances(20).subscribe((res) => expect(res).toEqual(mockCostAssistances));
    const req5 = httpTesting.expectOne(`${baseUrl}/patient-requests/20`);
    expect(req5.request.method).toBe('GET');
    req5.flush(mockCostAssistances);

    const mockDailies = [{ id: 5 }] as unknown as CostAssistanceDaily[];
    service.getCostAssistanceDailies(30).subscribe((res) => expect(res).toEqual(mockDailies));
    const req6 = httpTesting.expectOne(`${baseUrl}/30/dailies`);
    expect(req6.request.method).toBe('GET');
    req6.flush(mockDailies);

    const mockDailyCosts = [{ id: 6 }] as unknown as DailyCost[];
    service.getDailyCosts().subscribe((res) => expect(res).toEqual(mockDailyCosts));
    const req7 = httpTesting.expectOne(`${baseUrl}/daily-costs`);
    expect(req7.request.method).toBe('GET');
    req7.flush(mockDailyCosts);

    const mockProfessionals = [{ id: 7 }] as unknown as Professional[];
    service
      .getPaymentProfessionals()
      .subscribe((res) => expect(res).toEqual(mockProfessionals));
    const req8 = httpTesting.expectOne(`${baseUrl}/payment-professionals`);
    expect(req8.request.method).toBe('GET');
    req8.flush(mockProfessionals);
  });

  it('deve executar operações CRUD de ajudas de custo e diárias', () => {
    const mockResponse: ApiResponse = { message: 'OK' };
    const costAssistancePayload = { id: 1 } as unknown as PatientRequestCostAssistance;
    const dailyPayload = { id: 2 } as unknown as CostAssistanceDaily;

    service
      .createCostAssistance(15, costAssistancePayload)
      .subscribe((res) => expect(res).toEqual(mockResponse));
    const createReq = httpTesting.expectOne(`${baseUrl}/patient-requests/15`);
    expect(createReq.request.method).toBe('POST');
    expect(createReq.request.body).toEqual(costAssistancePayload);
    createReq.flush(mockResponse);

    service
      .updateCostAssistance(25, costAssistancePayload)
      .subscribe((res) => expect(res).toEqual(mockResponse));
    const updateReq = httpTesting.expectOne(`${baseUrl}/25`);
    expect(updateReq.request.method).toBe('PATCH');
    expect(updateReq.request.body).toEqual(costAssistancePayload);
    updateReq.flush(mockResponse);

    service.deleteCostAssistance(35).subscribe((res) => expect(res).toEqual(mockResponse));
    const deleteReq = httpTesting.expectOne(`${baseUrl}/35`);
    expect(deleteReq.request.method).toBe('DELETE');
    deleteReq.flush(mockResponse);

    service
      .createCostAssistanceDaily(45, dailyPayload)
      .subscribe((res) => expect(res).toEqual(mockResponse));
    const createDailyReq = httpTesting.expectOne(`${baseUrl}/45/dailies`);
    expect(createDailyReq.request.method).toBe('POST');
    expect(createDailyReq.request.body).toEqual(dailyPayload);
    createDailyReq.flush(mockResponse);

    service
      .updateCostAssistanceDaily(55, dailyPayload)
      .subscribe((res) => expect(res).toEqual(mockResponse));
    const updateDailyReq = httpTesting.expectOne(`${baseUrl}/dailies/55`);
    expect(updateDailyReq.request.method).toBe('PATCH');
    expect(updateDailyReq.request.body).toEqual(dailyPayload);
    updateDailyReq.flush(mockResponse);

    service.deleteCostAssistanceDaily(65).subscribe((res) => expect(res).toEqual(mockResponse));
    const deleteDailyReq = httpTesting.expectOne(`${baseUrl}/dailies/65`);
    expect(deleteDailyReq.request.method).toBe('DELETE');
    deleteDailyReq.flush(mockResponse);
  });

  it('deve executar tramitações e ações PATCH em solicitações', () => {
    const mockResponse: ApiResponse = { message: 'Atualizado' };
    const undoPayload = { reason: 'Ajuste de ajuda de custo' };
    const paymentPayload: ProcessCostAssistanceToPaymentPayload = {
      cost_assistance_id: 10,
      travel_id: 20,
      payment_professional_id: 5,
      attachments: [{ id: 1, file_id: 99 }],
    };

    service
      .undoPatientRequest(11, undoPayload)
      .subscribe((res) => expect(res).toEqual(mockResponse));
    const undoReq = httpTesting.expectOne(`${baseUrl}/patient-requests/11/undo`);
    expect(undoReq.request.method).toBe('PATCH');
    expect(undoReq.request.body).toEqual(undoPayload);
    undoReq.flush(mockResponse);

    service.finishBackPatientRequest(12).subscribe((res) => expect(res).toEqual(mockResponse));
    const finishBackReq = httpTesting.expectOne(`${baseUrl}/patient-requests/12/finish-back`);
    expect(finishBackReq.request.method).toBe('PATCH');
    expect(finishBackReq.request.body).toEqual({});
    finishBackReq.flush(mockResponse);

    service
      .processPatientRequestToPayment(13, paymentPayload)
      .subscribe((res) => expect(res).toEqual(mockResponse));
    const processPaymentReq = httpTesting.expectOne(
      `${baseUrl}/patient-requests/13/process-to-payment`
    );
    expect(processPaymentReq.request.method).toBe('PATCH');
    expect(processPaymentReq.request.body).toEqual(paymentPayload);
    processPaymentReq.flush(mockResponse);

    service.haltedPatientRequest(14).subscribe((res) => expect(res).toEqual(mockResponse));
    const haltedReq = httpTesting.expectOne(`${baseUrl}/patient-requests/14/halted`);
    expect(haltedReq.request.method).toBe('PATCH');
    expect(haltedReq.request.body).toEqual({});
    haltedReq.flush(mockResponse);

    service.archivePatientRequest(15).subscribe((res) => expect(res).toEqual(mockResponse));
    const archiveReq = httpTesting.expectOne(`${baseUrl}/patient-requests/15/archive`);
    expect(archiveReq.request.method).toBe('PATCH');
    expect(archiveReq.request.body).toEqual({});
    archiveReq.flush(mockResponse);

    service
      .movePatientRequestFromArchive(16)
      .subscribe((res) => expect(res).toEqual(mockResponse));
    const moveArchiveReq = httpTesting.expectOne(
      `${baseUrl}/patient-requests/16/move-from-archive`
    );
    expect(moveArchiveReq.request.method).toBe('PATCH');
    expect(moveArchiveReq.request.body).toEqual({});
    moveArchiveReq.flush(mockResponse);

    service
      .movePatientRequestFromHistory(17)
      .subscribe((res) => expect(res).toEqual(mockResponse));
    const moveHistoryReq = httpTesting.expectOne(
      `${baseUrl}/patient-requests/17/move-from-history`
    );
    expect(moveHistoryReq.request.method).toBe('PATCH');
    expect(moveHistoryReq.request.body).toEqual({});
    moveHistoryReq.flush(mockResponse);

    service
      .movePatientRequestFromOthers(18)
      .subscribe((res) => expect(res).toEqual(mockResponse));
    const moveOthersReq = httpTesting.expectOne(
      `${baseUrl}/patient-requests/18/move-from-others`
    );
    expect(moveOthersReq.request.method).toBe('PATCH');
    expect(moveOthersReq.request.body).toEqual({});
    moveOthersReq.flush(mockResponse);
  });
});