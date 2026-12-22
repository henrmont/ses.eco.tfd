import { ComponentFixture, TestBed } from '@angular/core/testing';

import { IssuedTravelsByMonth } from './issued-travels-by-month';

describe('IssuedTravelsByMonth', () => {
  let component: IssuedTravelsByMonth;
  let fixture: ComponentFixture<IssuedTravelsByMonth>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IssuedTravelsByMonth]
    })
    .compileComponents();

    fixture = TestBed.createComponent(IssuedTravelsByMonth);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
