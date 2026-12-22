import { ComponentFixture, TestBed } from '@angular/core/testing';

import { OpinionsData } from './opinions-data';

describe('OpinionsData', () => {
  let component: OpinionsData;
  let fixture: ComponentFixture<OpinionsData>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OpinionsData]
    })
    .compileComponents();

    fixture = TestBed.createComponent(OpinionsData);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
