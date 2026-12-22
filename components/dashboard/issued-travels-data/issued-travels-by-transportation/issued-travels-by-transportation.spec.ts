import { ComponentFixture, TestBed } from '@angular/core/testing';

import { IssuedTravelsByTransportation } from './issued-travels-by-transportation';

describe('IssuedTravelsByTransportation', () => {
  let component: IssuedTravelsByTransportation;
  let fixture: ComponentFixture<IssuedTravelsByTransportation>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IssuedTravelsByTransportation]
    })
    .compileComponents();

    fixture = TestBed.createComponent(IssuedTravelsByTransportation);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
