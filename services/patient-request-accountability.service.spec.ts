// src/app/tfd/services/patient-request-accountability.service.spec.ts
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/api-response.model';
import { AccountabilityDaily } from '../models/accountability-daily.model';
import { DailyCost } from '../models/daily-cost.model';
import { PatientRequestAccountability } from '../models/patient-request-accountability.model';
import { PatientRequest } from '../models/patient-request.model';
import { PatientRequestAccountabilityService } from './patient-request-accountability.service';

describe('PatientRequestAccountabilityService', () => {
  let service: PatientRequestAccountabilityService;
  let httpTesting: HttpTestingController;

  const baseUrl = `${environment.apiTfdUrl}/accountabilities`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        PatientRequestAccountabilityService,
      ],
    });

    service = TestBed.inject(PatientRequestAccountabilityService);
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

    const mockBalance = 1250.5;
    service.getBalance(10).subscribe((res) => expect(res).toBe(mockBalance));
    const req3 = httpTesting.expectOne(`${baseUrl}/patient-cares/10/balance`);
    expect(req3.request.method).toBe('GET');
    req3.flush(mockBalance);

    const mockAccountabilities = [{ id: 3 }] as unknown as PatientRequestAccountability[];
    service.getAccountabilities(20).subscribe((res) => expect(res).toEqual(mockAccountabilities));
    const req4 = httpTesting.expectOne(`${baseUrl}/patient-requests/20`);
    expect(req4.request.method).toBe('GET');
    req4.flush(mockAccountabilities);

    const mockDailies = [{ id: 4 }] as unknown as AccountabilityDaily[];
    service.getAccountabilityDailies(30).subscribe((res) => expect(res).toEqual(mockDailies));
    const req5 = httpTesting.expectOne(`${baseUrl}/30/dailies`);
    expect(req5.request.method).toBe('GET');
    req5.flush(mockDailies);

    const mockDailyCosts = [{ id: 5 }] as unknown as DailyCost[];
    service.getDailyCosts().subscribe((res) => expect(res).toEqual(mockDailyCosts));
    const req6 = httpTesting.expectOne(`${baseUrl}/daily-costs`);
    expect(req6.request.method).toBe('GET');
    req6.flush(mockDailyCosts);
  });

  it('deve executar operações CRUD de prestações de contas e diárias', () => {
    const mockResponse: ApiResponse = { message: 'OK' };
    const accountabilityPayload = { id: 1 } as unknown as PatientRequestAccountability;
    const dailyPayload = { id: 2 } as unknown as AccountabilityDaily;

    service
      .createAccountability(15, accountabilityPayload)
      .subscribe((res) => expect(res).toEqual(mockResponse));
    const createAccountabilityReq = httpTesting.expectOne(`${baseUrl}/patient-requests/15`);
    expect(createAccountabilityReq.request.method).toBe('POST');
    expect(createAccountabilityReq.request.body).toEqual(accountabilityPayload);
    createAccountabilityReq.flush(mockResponse);

    service
      .updateAccountability(25, accountabilityPayload)
      .subscribe((res) => expect(res).toEqual(mockResponse));
    const updateAccountabilityReq = httpTesting.expectOne(`${baseUrl}/25`);
    expect(updateAccountabilityReq.request.method).toBe('PATCH');
    expect(updateAccountabilityReq.request.body).toEqual(accountabilityPayload);
    updateAccountabilityReq.flush(mockResponse);

    service.deleteAccountability(35).subscribe((res) => expect(res).toEqual(mockResponse));
    const deleteAccountabilityReq = httpTesting.expectOne(`${baseUrl}/35`);
    expect(deleteAccountabilityReq.request.method).toBe('DELETE');
    deleteAccountabilityReq.flush(mockResponse);

    service
      .createAccountabilityDaily(45, dailyPayload)
      .subscribe((res) => expect(res).toEqual(mockResponse));
    const createDailyReq = httpTesting.expectOne(`${baseUrl}/45/dailies`);
    expect(createDailyReq.request.method).toBe('POST');
    expect(createDailyReq.request.body).toEqual(dailyPayload);
    createDailyReq.flush(mockResponse);

    service
      .updateAccountabilityDaily(55, dailyPayload)
      .subscribe((res) => expect(res).toEqual(mockResponse));
    const updateDailyReq = httpTesting.expectOne(`${baseUrl}/dailies/55`);
    expect(updateDailyReq.request.method).toBe('PATCH');
    expect(updateDailyReq.request.body).toEqual(dailyPayload);
    updateDailyReq.flush(mockResponse);

    service.deleteAccountabilityDaily(65).subscribe((res) => expect(res).toEqual(mockResponse));
    const deleteDailyReq = httpTesting.expectOne(`${baseUrl}/dailies/65`);
    expect(deleteDailyReq.request.method).toBe('DELETE');
    deleteDailyReq.flush(mockResponse);
  });

  it('deve executar tramitações e ações PATCH em solicitações', () => {
    const mockResponse: ApiResponse = { message: 'Atualizado' };

    service.haltedPatientRequest(12).subscribe((res) => expect(res).toEqual(mockResponse));
    const haltedReq = httpTesting.expectOne(`${baseUrl}/patient-requests/12/halted`);
    expect(haltedReq.request.method).toBe('PATCH');
    expect(haltedReq.request.body).toEqual({});
    haltedReq.flush(mockResponse);

    service.archivePatientRequest(13).subscribe((res) => expect(res).toEqual(mockResponse));
    const archiveReq = httpTesting.expectOne(`${baseUrl}/patient-requests/13/archive`);
    expect(archiveReq.request.method).toBe('PATCH');
    expect(archiveReq.request.body).toEqual({});
    archiveReq.flush(mockResponse);

    service
      .movePatientRequestFromArchive(14)
      .subscribe((res) => expect(res).toEqual(mockResponse));
    const moveArchiveReq = httpTesting.expectOne(
      `${baseUrl}/patient-requests/14/move-from-archive`
    );
    expect(moveArchiveReq.request.method).toBe('PATCH');
    expect(moveArchiveReq.request.body).toEqual({});
    moveArchiveReq.flush(mockResponse);

    service
      .movePatientRequestFromOthers(15)
      .subscribe((res) => expect(res).toEqual(mockResponse));
    const moveOthersReq = httpTesting.expectOne(
      `${baseUrl}/patient-requests/15/move-from-others`
    );
    expect(moveOthersReq.request.method).toBe('PATCH');
    expect(moveOthersReq.request.body).toEqual({});
    moveOthersReq.flush(mockResponse);
  });
});