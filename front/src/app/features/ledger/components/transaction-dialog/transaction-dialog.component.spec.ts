import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { FinanceStoreService } from '../../../../core/services/finance-store.service';
import { TransactionDialogComponent } from './transaction-dialog.component';

describe('TransactionDialogComponent: sugestão de categoria', () => {
  let http: HttpTestingController;
  let store: FinanceStoreService;

  function create(data: unknown = {}) {
    TestBed.configureTestingModule({
      imports: [TransactionDialogComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        { provide: MatDialogRef, useValue: { close: () => {} } },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(FinanceStoreService);
    store.categories.set([
      { id: 10, name: 'Mercado', type: 'EXPENSE', isDefault: true },
      { id: 20, name: 'Salário', type: 'INCOME', isDefault: true },
    ]);
    const fixture = TestBed.createComponent(TransactionDialogComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  afterEach(() => http.verify());

  it('preenche a categoria sugerida quando a pessoa ainda não escolheu', () => {
    const c = create();
    c.form.controls.description.setValue('Supermercado Extra');
    c.onDescriptionBlur();
    http.expectOne((r) => r.url.endsWith('/analytics/categorize')).flush({ categoryId: 10, categoryName: 'Mercado', origem: 'IA' });
    expect(c.form.controls.categoryId.value).toBe(10);
    expect(c.suggestedId()).toBe(10);
  });

  it('trocar a categoria depois apaga o aviso de sugestão', () => {
    const c = create();
    c.form.controls.description.setValue('Supermercado Extra');
    c.onDescriptionBlur();
    http.expectOne((r) => r.url.endsWith('/analytics/categorize')).flush({ categoryId: 10, categoryName: 'Mercado', origem: 'IA' });
    c.form.controls.categoryId.setValue(null);
    expect(c.suggestedId()).toBeNull();
  });

  it('não sugere se já há categoria escolhida', () => {
    const c = create();
    c.form.controls.categoryId.setValue(10);
    c.form.controls.description.setValue('Supermercado Extra');
    c.onDescriptionBlur();
    http.expectNone((r) => r.url.endsWith('/analytics/categorize'));
  });

  it('não sugere com descrição curta nem repete para o mesmo texto', () => {
    const c = create();
    c.form.controls.description.setValue('ab');
    c.onDescriptionBlur();
    http.expectNone((r) => r.url.endsWith('/analytics/categorize'));
    c.form.controls.description.setValue('Padaria do Zé');
    c.onDescriptionBlur();
    http.expectOne((r) => r.url.endsWith('/analytics/categorize')).flush({ categoryId: null, categoryName: null, origem: 'IA' });
    c.onDescriptionBlur();
    http.expectNone((r) => r.url.endsWith('/analytics/categorize'));
  });

  it('ignora sugestão de categoria de outro tipo (receita numa despesa)', () => {
    const c = create();
    c.form.controls.description.setValue('Pagamento recebido');
    c.onDescriptionBlur();
    http.expectOne((r) => r.url.endsWith('/analytics/categorize')).flush({ categoryId: 20, categoryName: 'Salário', origem: 'IA' });
    expect(c.form.controls.categoryId.value).toBeNull();
  });

  it('falha da IA não preenche nada e não quebra', () => {
    const c = create();
    c.form.controls.description.setValue('Algo qualquer');
    c.onDescriptionBlur();
    http.expectOne((r) => r.url.endsWith('/analytics/categorize')).flush('erro', { status: 500, statusText: 'Erro' });
    expect(c.form.controls.categoryId.value).toBeNull();
    expect(c.suggesting()).toBeFalse();
  });

  it('ao editar um lançamento existente não sugere', () => {
    const c = create({ transaction: { id: 1, userId: 1, categoryId: 10, description: 'Antigo', value: 5, type: 'EXPENSE', date: '2026-12-01' } });
    c.onDescriptionBlur();
    http.expectNone((r) => r.url.endsWith('/analytics/categorize'));
  });
});
