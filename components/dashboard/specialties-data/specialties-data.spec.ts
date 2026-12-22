import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SpecialtiesData } from './specialties-data';

describe('SpecialtiesData', () => {
  let component: SpecialtiesData;
  let fixture: ComponentFixture<SpecialtiesData>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SpecialtiesData]
    })
    .compileComponents();

    fixture = TestBed.createComponent(SpecialtiesData);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
