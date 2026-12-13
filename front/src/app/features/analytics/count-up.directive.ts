import { Directive, ElementRef, Input, OnChanges, OnDestroy, inject } from '@angular/core';

/**
 * Faz um número "contar" de 0 até o valor quando aparece na tela.
 * Respeita a preferência do sistema por menos movimento.
 */
@Directive({ selector: '[appCountUp]', standalone: true })
export class CountUpDirective implements OnChanges, OnDestroy {
  @Input({ required: true }) appCountUp = 0;
  /** 'brl' formata como R$ sem centavos; 'int' mostra inteiro. */
  @Input() countFormat: 'brl' | 'int' = 'int';
  @Input() countPrefix = '';
  @Input() countSuffix = '';

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private frame = 0;

  ngOnChanges(): void {
    cancelAnimationFrame(this.frame);
    const end = Number(this.appCountUp) || 0;
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || end === 0) {
      this.write(end);
      return;
    }
    const start = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / 900);
      const eased = 1 - Math.pow(1 - k, 3);
      this.write(end * eased);
      if (k < 1) this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
  }

  private write(v: number): void {
    const r = Math.round(v);
    const text =
      this.countFormat === 'brl'
        ? r.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
        : r.toLocaleString('pt-BR');
    this.el.nativeElement.textContent = `${this.countPrefix}${text}${this.countSuffix}`;
  }
}
