// src/app/tfd/services/patient-request-travel.service.spec.ts
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/api-response.model';
import { PatientRequestTravel } from '../models/patient-request-travel.model';
import { PatientRequest } from '../models/patient-request.model';
import { TravelPassenger } from '../models/travel-passenger.model';
import { TravelRoute } from '../models/travel-route.model';
import { PatientRequestTravelService } from './patient-request-travel.service';

describe('PatientRequestTravelService', () => {
  let service: PatientRequestTravelService;
  let httpTesting: HttpTestingController;

  const baseUrl = `${environment.apiTfdUrl}/travels`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        PatientRequestTravelService,
      ],
    });

    service = TestBed.inject(PatientRequestTravelService);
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

    const mockEscorts = [{ id: 3 }];
    service.getPatientEscorts(10).subscribe((res) => expect(res).toEqual(mockEscorts));
    const req3 = httpTesting.expectOne(`${baseUrl}/patient-cares/10/escorts`);
    expect(req3.request.method).toBe('GET');
    req3.flush(mockEscorts);

    const mockTravels = [{ id: 4 }] as unknown as PatientRequestTravel[];
    service.getTravels(20).subscribe((res) => expect(res).toEqual(mockTravels));
    const req4 = httpTesting.expectOne(`${baseUrl}/patient-requests/20`);
    expect(req4.request.method).toBe('GET');
    req4.flush(mockTravels);

    const mockPassengers = [{ id: 5 }] as unknown as TravelPassenger[];
    service.getPassengers(30).subscribe((res) => expect(res).toEqual(mockPassengers));
    const req5 = httpTesting.expectOne(`${baseUrl}/30/passengers`);
    expect(req5.request.method).toBe('GET');
    req5.flush(mockPassengers);

    const mockRoutes = [{ id: 6 }] as unknown as TravelRoute[];
    service.getRoutes(40).subscribe((res) => expect(res).toEqual(mockRoutes));
    const req6 = httpTesting.expectOne(`${baseUrl}/40/routes`);
    expect(req6.request.method).toBe('GET');
    req6.flush(mockRoutes);
  });

  it('deve executar operações CRUD de viagens e passageiros', () => {
    const mockResponse: ApiResponse = { message: 'OK' };
    const travelPayload = { id: 1 } as unknown as PatientRequestTravel;
    const passengerPayload = { id: 2 } as unknown as TravelPassenger;

    service.createTravel(15, travelPayload).subscribe((res) => expect(res).toEqual(mockResponse));
    const createTravelReq = httpTesting.expectOne(`${baseUrl}/patient-requests/15`);
    expect(createTravelReq.request.method).toBe('POST');
    expect(createTravelReq.request.body).toEqual(travelPayload);
    createTravelReq.flush(mockResponse);

    service.updateTravel(25, travelPayload).subscribe((res) => expect(res).toEqual(mockResponse));
    const updateTravelReq = httpTesting.expectOne(`${baseUrl}/25`);
    expect(updateTravelReq.request.method).toBe('PATCH');
    expect(updateTravelReq.request.body).toEqual(travelPayload);
    updateTravelReq.flush(mockResponse);

    service.deleteTravel(35).subscribe((res) => expect(res).toEqual(mockResponse));
    const deleteTravelReq = httpTesting.expectOne(`${baseUrl}/35`);
    expect(deleteTravelReq.request.method).toBe('DELETE');
    deleteTravelReq.flush(mockResponse);

    const importData = { file: 'base64' };
    service.importTravels(importData).subscribe((res) => expect(res).toEqual(mockResponse));
    const importReq = httpTesting.expectOne(`${baseUrl}/import`);
    expect(importReq.request.method).toBe('POST');
    expect(importReq.request.body).toEqual(importData);
    importReq.flush(mockResponse);

    service
      .createPassenger(45, passengerPayload)
      .subscribe((res) => expect(res).toEqual(mockResponse));
    const createPassengerReq = httpTesting.expectOne(`${baseUrl}/45/passengers`);
    expect(createPassengerReq.request.method).toBe('POST');
    expect(createPassengerReq.request.body).toEqual(passengerPayload);
    createPassengerReq.flush(mockResponse);

    service
      .updatePassenger(55, passengerPayload)
      .subscribe((res) => expect(res).toEqual(mockResponse));
    const updatePassengerReq = httpTesting.expectOne(`${baseUrl}/passengers/55`);
    expect(updatePassengerReq.request.method).toBe('PATCH');
    expect(updatePassengerReq.request.body).toEqual(passengerPayload);
    updatePassengerReq.flush(mockResponse);

    service.deletePassenger(65).subscribe((res) => expect(res).toEqual(mockResponse));
    const deletePassengerReq = httpTesting.expectOne(`${baseUrl}/passengers/65`);
    expect(deletePassengerReq.request.method).toBe('DELETE');
    deletePassengerReq.flush(mockResponse);
  });

  it('deve enviar FormData em createRoute e updateRoute e serializar diferentes tipos de valores', () => {
    const mockResponse: ApiResponse = { message: 'Salvo' };
    const file = new File(['conteudo'], 'rota.pdf', { type: 'application/pdf' });
    const blob = new Blob(['blob'], { type: 'text/plain' });
    const momentLike = {
      format: (pattern: string) => (pattern === 'YYYY-MM-DD' ? '2026-12-10' : ''),
    };
    const dateObj = new Date('2026-12-11T15:30:00.000Z');

    const routePayload = {
      origin: 'Cuiabá',
      destination: 'São Paulo',
      distance: 1580,
      ignoredNull: null,
      ignoredUndefined: undefined,
      document: file,
      attachment: blob,
      departure: momentLike,
      arrival: dateObj,
      active: true,
      cancelled: false,
    } as unknown as TravelRoute;

    service.createRoute(70, routePayload).subscribe((res) => expect(res).toEqual(mockResponse));
    const createRouteReq = httpTesting.expectOne(`${baseUrl}/70/routes`);
    expect(createRouteReq.request.method).toBe('POST');
    expect(createRouteReq.request.body).toBeInstanceOf(FormData);

    const postForm = createRouteReq.request.body as FormData;
    expect(postForm.get('origin')).toBe('Cuiabá');
    expect(postForm.get('destination')).toBe('São Paulo');
    expect(postForm.get('distance')).toBe('1580');
    expect(postForm.has('ignoredNull')).toBe(false);
    expect(postForm.has('ignoredUndefined')).toBe(false);
    expect(postForm.get('document')).toBeInstanceOf(File);
    expect(postForm.get('attachment')).toBeInstanceOf(Blob);
    expect(postForm.get('departure')).toBe('2026-12-10');
    expect(postForm.get('arrival')).toBe('2026-12-11');
    expect(postForm.get('active')).toBe('1');
    expect(postForm.get('cancelled')).toBe('0');
    createRouteReq.flush(mockResponse);

    service.updateRoute(80, routePayload).subscribe((res) => expect(res).toEqual(mockResponse));
    const updateRouteReq = httpTesting.expectOne(`${baseUrl}/routes/80`);
    expect(updateRouteReq.request.method).toBe('PATCH');
    expect(updateRouteReq.request.body).toBeInstanceOf(FormData);
    updateRouteReq.flush(mockResponse);

    service.deleteRoute(90).subscribe((res) => expect(res).toEqual(mockResponse));
    const deleteRouteReq = httpTesting.expectOne(`${baseUrl}/routes/90`);
    expect(deleteRouteReq.request.method).toBe('DELETE');
    deleteRouteReq.flush(mockResponse);
  });

  it('deve executar tramitações e ações PATCH em solicitações', () => {
    const mockResponse: ApiResponse = { message: 'Atualizado' };
    const undoPayload = { reason: 'Correção de dados' };

    service
      .undoPatientRequest(12, undoPayload)
      .subscribe((res) => expect(res).toEqual(mockResponse));
    const undoReq = httpTesting.expectOne(`${baseUrl}/patient-requests/12/undo`);
    expect(undoReq.request.method).toBe('PATCH');
    expect(undoReq.request.body).toEqual(undoPayload);
    undoReq.flush(mockResponse);

    service.finishBackPatientRequest(13).subscribe((res) => expect(res).toEqual(mockResponse));
    const finishBackReq = httpTesting.expectOne(`${baseUrl}/patient-requests/13/finish-back`);
    expect(finishBackReq.request.method).toBe('PATCH');
    expect(finishBackReq.request.body).toEqual({});
    finishBackReq.flush(mockResponse);

    service.archivePatientRequest(14).subscribe((res) => expect(res).toEqual(mockResponse));
    const archiveReq = httpTesting.expectOne(`${baseUrl}/patient-requests/14/archive`);
    expect(archiveReq.request.method).toBe('PATCH');
    expect(archiveReq.request.body).toEqual({});
    archiveReq.flush(mockResponse);

    service.haltedPatientRequest(15).subscribe((res) => expect(res).toEqual(mockResponse));
    const haltedReq = httpTesting.expectOne(`${baseUrl}/patient-requests/15/halted`);
    expect(haltedReq.request.method).toBe('PATCH');
    expect(haltedReq.request.body).toEqual({});
    haltedReq.flush(mockResponse);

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
      .movePatientRequestFromOthers(17)
      .subscribe((res) => expect(res).toEqual(mockResponse));
    const moveOthersReq = httpTesting.expectOne(
      `${baseUrl}/patient-requests/17/move-from-others`
    );
    expect(moveOthersReq.request.method).toBe('PATCH');
    expect(moveOthersReq.request.body).toEqual({});
    moveOthersReq.flush(mockResponse);
  });
});