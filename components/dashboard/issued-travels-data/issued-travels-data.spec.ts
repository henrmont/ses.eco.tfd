import { ComponentFixture, TestBed } from '@angular/core/testing';

import { IssuedTravelsData } from './issued-travels-data';

describe('IssuedTravelsData', () => {
  let component: IssuedTravelsData;
  let fixture: ComponentFixture<IssuedTravelsData>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IssuedTravelsData]
    })
    .compileComponents();

    fixture = TestBed.createComponent(IssuedTravelsData);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
