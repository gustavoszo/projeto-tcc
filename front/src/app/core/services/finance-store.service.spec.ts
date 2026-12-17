import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FinanceStoreService } from './finance-store.service';

describe('FinanceStoreService: mês escolhido', () => {
  let store: FinanceStoreService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    store = TestBed.inject(FinanceStoreService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.match(() => true));

  it('começa no mês atual', () => {
    expect(store.selectedMonth()).toBe(store.today.slice(0, 7));
    expect(store.isCurrentMonth()).toBeTrue();
    expect(store.refDate()).toBe(store.today);
  });

  it('mês passado: referência é o último dia do mês', () => {
    store.selectedMonth.set('2024-02');
    expect(store.isPastMonth()).toBeTrue();
    expect(store.refDate()).toBe('2024-02-29');
    expect(store.selectedMonthNumber()).toBe(2);
    expect(store.selectedYear()).toBe(2024);
  });

  it('mês futuro: referência é o dia 1', () => {
    store.selectedMonth.set('2999-07');
    expect(store.isFutureMonth()).toBeTrue();
    expect(store.refDate()).toBe('2999-07-01');
  });

  it('trocar de mês recarrega os orçamentos desse mês', () => {
    store.selectMonth('2024-02');
    const req = http.expectOne((r) => r.url.includes('/budgets') && r.params.get('month') === '2' && r.params.get('year') === '2024');
    req.flush([]);
    expect(store.selectedMonth()).toBe('2024-02');
  });

  it('escolher o mesmo mês não faz requisição', () => {
    store.selectMonth(store.selectedMonth());
    http.expectNone((r) => r.url.includes('/budgets'));
  });

  it('limites do seletor incluem o mês atual e os lançamentos mais antigos e mais novos', () => {
    store.transactions.set([
      { id: 1, userId: 1, categoryId: 1, description: 'a', value: 1, type: 'EXPENSE', date: '2025-03-10' },
      { id: 2, userId: 1, categoryId: 1, description: 'b', value: 1, type: 'EXPENSE', date: '2999-01-10' },
    ]);
    expect(store.monthBounds()).toEqual({ min: '2025-03', max: '2999-01' });
  });
});
