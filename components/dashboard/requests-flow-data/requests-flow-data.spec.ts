import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RequestsFlowData } from './requests-flow-data';

describe('RequestsFlowData', () => {
  let component: RequestsFlowData;
  let fixture: ComponentFixture<RequestsFlowData>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RequestsFlowData]
    })
    .compileComponents();

    fixture = TestBed.createComponent(RequestsFlowData);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
