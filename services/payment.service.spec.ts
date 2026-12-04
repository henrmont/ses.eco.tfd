// src/app/tfd/services/payment.service.spec.ts
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/api-response.model';
import { BudgetAllocation } from '../models/budget-allocation.model';
import { Payment } from '../models/payment.model';
import { PaymentService, PaymentsListResponse } from './payment.service';

describe('PaymentService', () => {
  let service: PaymentService;
  let httpTesting: HttpTestingController;

  const baseUrl = `${environment.apiTfdUrl}/payments`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        PaymentService,
      ],
    });

    service = TestBed.inject(PaymentService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('deve ser criado', () => {
    expect(service).toBeTruthy();
  });

  it('deve executar requisições GET de consulta', () => {
    const mockListResponse: PaymentsListResponse = {
      payments: [{ id: 1 }] as unknown as Payment[],
      budget_allocation: { id: 10 } as unknown as BudgetAllocation,
    };

    service.getPayments().subscribe((res) => expect(res).toEqual(mockListResponse));
    const req1 = httpTesting.expectOne(`${baseUrl}`);
    expect(req1.request.method).toBe('GET');
    req1.flush(mockListResponse);

    const mockArchivedResponse: PaymentsListResponse = {
      payments: [{ id: 2 }] as unknown as Payment[],
      budget_allocation: null,
    };

    service.getArchivePayments().subscribe((res) => expect(res).toEqual(mockArchivedResponse));
    const req2 = httpTesting.expectOne(`${baseUrl}/archived`);
    expect(req2.request.method).toBe('GET');
    req2.flush(mockArchivedResponse);
  });

  it('deve executar atualização PATCH de pagamento', () => {
    const mockResponse: ApiResponse = { message: 'Atualizado com sucesso' };
    const payload = {
      sigadoc: 'SIG-2026-01',
      creditor: 'CRED-123',
      document_number: 'DOC-456',
    };

    service.updatePayment(33, payload).subscribe((res) => expect(res).toEqual(mockResponse));
    const req = httpTesting.expectOne(`${baseUrl}/33`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual(payload);
    req.flush(mockResponse);
  });

  it('deve executar tramitações e ações PATCH em pagamentos e solicitações', () => {
    const mockResponse: ApiResponse = { message: 'Operação concluída' };

    service.haltedPayment(11).subscribe((res) => expect(res).toEqual(mockResponse));
    const haltedReq = httpTesting.expectOne(`${baseUrl}/11/halted`);
    expect(haltedReq.request.method).toBe('PATCH');
    expect(haltedReq.request.body).toEqual({});
    haltedReq.flush(mockResponse);

    service.archivePayment(12).subscribe((res) => expect(res).toEqual(mockResponse));
    const archiveReq = httpTesting.expectOne(`${baseUrl}/12/archive`);
    expect(archiveReq.request.method).toBe('PATCH');
    expect(archiveReq.request.body).toEqual({});
    archiveReq.flush(mockResponse);

    service.movePaymentFromArchive(13).subscribe((res) => expect(res).toEqual(mockResponse));
    const moveArchiveReq = httpTesting.expectOne(`${baseUrl}/13/move-from-archive`);
    expect(moveArchiveReq.request.method).toBe('PATCH');
    expect(moveArchiveReq.request.body).toEqual({});
    moveArchiveReq.flush(mockResponse);

    service.movePaymentFromOthers(14).subscribe((res) => expect(res).toEqual(mockResponse));
    const moveOthersReq = httpTesting.expectOne(`${baseUrl}/14/move-from-others`);
    expect(moveOthersReq.request.method).toBe('PATCH');
    expect(moveOthersReq.request.body).toEqual({});
    moveOthersReq.flush(mockResponse);

    const undoPayload = { to: 'social', reason: 'Ajuste de documentação' };
    service
      .undoPatientRequest(15, undoPayload)
      .subscribe((res) => expect(res).toEqual(mockResponse));
    const undoReq = httpTesting.expectOne(`${baseUrl}/patient-requests/15/undo`);
    expect(undoReq.request.method).toBe('PATCH');
    expect(undoReq.request.body).toEqual(undoPayload);
    undoReq.flush(mockResponse);
  });

  it('deve executar requisições GET de download de PDF com responseType "blob"', () => {
    const mergedBlob = new Blob(['merged-pdf'], { type: 'application/pdf' });
    service.downloadMergedPdf(21).subscribe((res) => {
      expect(res).toBeInstanceOf(Blob);
      expect(res.type).toBe('application/pdf');
    });
    const mergedReq = httpTesting.expectOne(`${baseUrl}/21/download-merged-pdf`);
    expect(mergedReq.request.method).toBe('GET');
    expect(mergedReq.request.responseType).toBe('blob');
    mergedReq.flush(mergedBlob);

    const memoBlob = new Blob(['memo-pdf'], { type: 'application/pdf' });
    service.downloadMemoPdf(22).subscribe((res) => {
      expect(res).toBeInstanceOf(Blob);
      expect(res.type).toBe('application/pdf');
    });
    const memoReq = httpTesting.expectOne(`${baseUrl}/22/download-memo-pdf`);
    expect(memoReq.request.method).toBe('GET');
    expect(memoReq.request.responseType).toBe('blob');
    memoReq.flush(memoBlob);
  });
});