import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DailyAllowancesData } from './daily-allowances-data';

describe('DailyAllowancesData', () => {
  let component: DailyAllowancesData;
  let fixture: ComponentFixture<DailyAllowancesData>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DailyAllowancesData]
    })
    .compileComponents();

    fixture = TestBed.createComponent(DailyAllowancesData);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
