import { ComponentFixture, TestBed } from '@angular/core/testing';

import { IssuedTravelsTopDestinations } from './issued-travels-top-destinations';

describe('IssuedTravelsTopDestinations', () => {
  let component: IssuedTravelsTopDestinations;
  let fixture: ComponentFixture<IssuedTravelsTopDestinations>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IssuedTravelsTopDestinations]
    })
    .compileComponents();

    fixture = TestBed.createComponent(IssuedTravelsTopDestinations);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
