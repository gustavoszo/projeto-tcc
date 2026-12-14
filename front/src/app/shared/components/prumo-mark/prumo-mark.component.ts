import { Component, Input } from '@angular/core';

/** Marca do Prumo (o "P"), desenhada inline para não depender de arquivo estático. */
@Component({
  selector: 'app-prumo-mark',
  standalone: true,
  template: `
    <svg
      [attr.width]="size"
      [attr.height]="size"
      viewBox="0 0 160 160"
      role="img"
      aria-label="Prumo"
      focusable="false"
    >
      <rect width="160" height="160" rx="36" fill="#000" />
      <g transform="translate(24 24) scale(0.7)">
        <path d="M48 20h16v96l-8 22-8-22z" fill="#fff" />
        <circle cx="94" cy="58" r="30" fill="none" stroke="#fff" stroke-width="16" />
      </g>
    </svg>
  `,
  styles: [':host { display: inline-flex; flex: none; line-height: 0; } svg { display: block; border-radius: 22%; }'],
})
export class PrumoMarkComponent {
  @Input() size = 32;
}
