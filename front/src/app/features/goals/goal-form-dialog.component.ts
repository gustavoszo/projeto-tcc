import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { Goal, GoalType } from '../../core/models/goal.model';
import { FinanceStoreService } from '../../core/services/finance-store.service';
import { GOAL_COLORS, GOAL_ICONS, colorOf, defaultColor, defaultIcon, iconOf, soft } from './goals.logic';

/** "2027-03" -> "2027-03-31" */
function lastDayOfMonth(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
}

export interface GoalFormData {
  /** Sem meta = criar; com meta = editar. */
  goal?: Goal;
  type?: GoalType;
}

@Component({
  selector: 'app-goal-form-dialog',
  standalone: true,
  imports: [ReactiveFormsModule, MatIconModule],
  templateUrl: './goal-form-dialog.component.html',
  styleUrl: './goal-form-dialog.component.scss',
})
export class GoalFormDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly ref = inject(MatDialogRef<GoalFormDialogComponent>);
  private readonly store = inject(FinanceStoreService);
  readonly data = inject<GoalFormData>(MAT_DIALOG_DATA);

  readonly editing = !!this.data.goal;
  readonly icons = GOAL_ICONS;
  readonly colors = GOAL_COLORS;
  readonly minMonth = this.store.today.slice(0, 7);
  readonly saving = signal(false);

  readonly type = signal<GoalType>(this.data.goal?.type ?? this.data.type ?? 'GOAL');
  readonly icon = signal<string>(this.data.goal ? iconOf(this.data.goal) : defaultIcon({ type: this.type() }));
  readonly color = signal<string>(this.data.goal ? colorOf(this.data.goal) : defaultColor({ type: this.type() }));
  private iconTouched = this.editing;
  private colorTouched = this.editing;

  readonly form = this.fb.nonNullable.group({
    name: [this.data.goal?.name ?? '', [Validators.required, Validators.maxLength(80)]],
    targetValue: [this.data.goal?.targetValue ?? (null as number | null)],
    // Só mês e ano (AAAA-MM); guardamos o último dia do mês.
    deadline: [this.data.goal?.deadline?.slice(0, 7) ?? ''],
  });

  readonly bubbleBg = computed(() => soft(this.color(), 0.14));

  constructor() {
    this.applyTargetRule();
  }

  setType(t: GoalType): void {
    this.type.set(t);
    if (!this.iconTouched) this.icon.set(defaultIcon({ type: t }));
    if (!this.colorTouched) this.color.set(defaultColor({ type: t }));
    this.applyTargetRule();
  }

  pickIcon(name: string): void {
    this.iconTouched = true;
    this.icon.set(name);
  }

  pickColor(c: string): void {
    this.colorTouched = true;
    this.color.set(c);
  }

  /** Meta precisa de valor alvo; investimento pode ficar sem. */
  private applyTargetRule(): void {
    const c = this.form.controls.targetValue;
    c.setValidators(this.type() === 'GOAL' ? [Validators.required, Validators.min(0.01)] : [Validators.min(0.01)]);
    c.updateValueAndValidity();
  }

  get nameError(): boolean {
    const c = this.form.controls.name;
    return c.invalid && c.touched;
  }

  get targetError(): boolean {
    const c = this.form.controls.targetValue;
    return c.invalid && c.touched;
  }

  submit(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const base = {
      name: v.name.trim(),
      targetValue: v.targetValue ? Number(v.targetValue) : null,
      deadline: v.deadline ? lastDayOfMonth(v.deadline) : null,
      icon: this.icon(),
      color: this.color(),
    };
    this.saving.set(true);
    setTimeout(() => this.saving.set(false), 4000); // libera de novo se o servidor recusar
    const done = () => this.ref.close(true);
    if (this.data.goal) {
      this.store.updateGoal(this.data.goal.id, base, done);
    } else {
      this.store.createGoal({ ...base, type: this.type() }, done);
    }
  }

  cancel(): void {
    this.ref.close(false);
  }
}
